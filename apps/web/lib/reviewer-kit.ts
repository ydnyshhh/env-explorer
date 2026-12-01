import {z} from "zod";
import {slugSchema,type RecordMap,type ReviewLineage} from "./contracts";
import type {ResearchDataSource} from "./data";
import {isReviewerKitIndex,reviewerKitPrefix} from "./routing";

export const kitByteLimit=10_000_000;
export const kitIndexLimit=256_000;
export const kitManifestName="manifest.json";
export const kitChecksumsName="checksums.sha256";
export const kitKey=/^[a-z0-9][a-z0-9-]{0,63}$/;
export const kitRecordKey=/^[A-Za-z0-9_:/.-]{1,200}$/;
const sourceKey=z.string().regex(kitRecordKey);
const checksum=z.string().regex(/^[a-f0-9]{64}$/);
const text=z.string().min(1).max(800);
const mediaFormats={"application/json":"json","application/x-ndjson":"jsonl","text/csv":"csv","text/plain":"txt"} as const;
const extensions={json:[".json"],jsonl:[".jsonl"],csv:[".csv"],txt:[".txt",".md"]};
const reservedPath=/(?:^|[/_.-])(?:hidden|private|trusted|reviewer|reference|answers?|solutions?|expected|golden?|oracle|graders?|evaluators?|secrets?|held[-_]?out)(?=$|[/_.-])/i;
const devicePath=/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export function validKitPath(path:string){
 const segments=path.split("/");
 return path.length<=200&&segments.length<=6&&!reservedPath.test(path)&&segments.every(segment=>
  /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(segment)&&!segment.endsWith(".")&&!devicePath.test(segment));
}
function unique<T>(values:T[]){return new Set(values).size===values.length;}
function exactKeys(expected:string[],actual:string[]){
 const wanted=new Set(expected);
 return wanted.size===expected.length&&actual.length===expected.length&&unique(actual)&&actual.every(id=>wanted.has(id));
}
function distinctPaths(paths:string[]){
 const files=new Set<string>(), directories=new Map<string,string>();
 for(const path of paths){
  const key=path.toLowerCase();
  if(files.has(key)||directories.has(key))return false;
  files.add(key);
  const parts=path.split("/");
  for(let end=1;end<parts.length;end++){
   const prefix=parts.slice(0,end).join("/"), folded=prefix.toLowerCase();
   if(files.has(folded)||directories.has(folded)&&directories.get(folded)!==prefix)return false;
   directories.set(folded,prefix);
  }
 }
 return true;
}

const basisRecord=z.strictObject({id:sourceKey,sha256:checksum});
const kitEntry=z.strictObject({artifactId:sourceKey,path:z.string().refine(validKitPath),bytes:z.number().int().positive().max(kitByteLimit),
 sha256:checksum,ownerKind:z.enum(["dataset","task","run"]),ownerId:sourceKey,
 mediaType:z.enum(["application/json","application/x-ndjson","text/csv","text/plain"])}).refine(entry=>
 extensions[mediaFormats[entry.mediaType]].some(suffix=>entry.path.toLowerCase().endsWith(suffix))&&
 (entry.ownerKind!=="run"||entry.mediaType==="application/json"&&entry.bytes<=2_000_000));
export const reviewerKit=z.strictObject({schemaVersion:z.literal("reviewer-kit/1.0"),kitId:z.string().regex(kitKey),
 project:slugSchema.exclude(["offsec-gym"]),datasetId:sourceKey,sourceCheckout:z.string().regex(/^[a-f0-9]{40}$/),
 snapshotId:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/),snapshotSha256:checksum,title:text,purpose:text,licenseNote:text,
 scope:z.strictObject({taskIds:z.array(sourceKey).max(25),runIds:z.array(sourceKey).max(100),evidenceKind:z.literal("approved_reviewer")}),
 basis:z.strictObject({dataset:checksum,tasks:z.array(basisRecord).max(25),runs:z.array(basisRecord).max(100),studies:z.array(basisRecord).max(100)}),
 limitations:z.array(text).min(1).max(12),entries:z.array(kitEntry).min(1).max(40),
}).refine(kit=>{
 const owners={dataset:[kit.datasetId],task:kit.scope.taskIds,run:kit.scope.runIds};
 return distinctPaths([kitManifestName,kitChecksumsName,...kit.entries.map(entry=>entry.path)])&&
  unique(kit.entries.map(entry=>entry.artifactId))&&kit.entries.reduce((sum,entry)=>sum+entry.bytes,0)<=kitByteLimit&&
  exactKeys(kit.scope.taskIds,kit.basis.tasks.map(row=>row.id))&&exactKeys(kit.scope.runIds,kit.basis.runs.map(row=>row.id))&&
  unique(kit.basis.studies.map(row=>row.id))&&kit.entries.every(entry=>
   owners[entry.ownerKind].includes(entry.ownerId)&&!entry.artifactId.startsWith(reviewerKitPrefix));
});
export type ReviewerKit=z.infer<typeof reviewerKit>;
export type KitEntry=z.infer<typeof kitEntry>;
type Dataset=RecordMap["dataset"];
type Artifact=RecordMap["artifact"];
type Project=Dataset["project"];
type Snapshot={snapshotId:string;snapshotSha256:string;sourceCheckout?:string};

export function sameReviewSnapshot(lineage:ReviewLineage|undefined,snapshot:Snapshot){
 return !!lineage&&lineage.snapshotId===snapshot.snapshotId&&lineage.snapshotSha256===snapshot.snapshotSha256;
}
function sameSource(lineage:ReviewLineage|undefined,snapshot:Snapshot){
 return !!lineage&&sameReviewSnapshot(lineage,snapshot)&&lineage.sourceCheckout===snapshot.sourceCheckout;
}
export function usableKitIndex(dataset:Dataset,artifact:Artifact){
 return dataset.project!=="offsec-gym"&&artifact.project===dataset.project&&isReviewerKitIndex(artifact.id)&&
  !!dataset.artifactIds?.includes(artifact.id)&&artifact.format==="json"&&!artifact.traceRun&&artifact.bytes<=kitIndexLimit&&
  !!dataset.lineage&&sameSource(artifact.lineage,dataset.lineage);
}

async function exactRecord<K extends "dataset"|"artifact"|"task">(source:ResearchDataSource,kind:K,project:Project,id:string,signal:AbortSignal){
 const {rows,count}=await source.list(kind,{project,id,size:2},signal);
 if(count!==1||rows.length!==1||rows[0].project!==project||rows[0].id!==id)throw new Error("An exact kit record is unavailable.");
 return rows[0];
}
async function scopeRecords<K extends "artifact"|"task"|"run"|"study">(source:ResearchDataSource,kind:K,project:Project,ids:string[],signal:AbortSignal){
 const entries:RecordMap[K][]=[];
 for(let i=0;i<ids.length;i+=25){
  signal.throwIfAborted();
  const batch=ids.slice(i,i+25);
  const {rows,count}=await source.list(kind,{project,ids:batch,size:25},signal);
  if(count!==batch.length||!exactKeys(batch,rows.map(row=>row.id))||rows.some(row=>row.project!==project)){
   throw new Error("A kit member or its owning record is unavailable.");
  }
  entries.push(...rows);
 }
 return entries;
}

function checkIndex(kit:ReviewerKit,dataset:Dataset,index:Artifact){
 if(!usableKitIndex(dataset,index)||index.id!==reviewerKitPrefix+kit.kitId||kit.project!==dataset.project||
    kit.datasetId!==dataset.id||!sameSource(dataset.lineage,kit)||!kit.scope.taskIds.every(id=>dataset.taskIds?.includes(id))){
  throw new Error("The kit index does not match its authorized dataset and snapshot.");
 }
}

async function resolveScope(source:ResearchDataSource,kit:ReviewerKit,dataset:Dataset,signal:AbortSignal){
 const [tasks,runs,members]=await Promise.all([
  scopeRecords(source,"task",kit.project,kit.scope.taskIds,signal),scopeRecords(source,"run",kit.project,kit.scope.runIds,signal),
  scopeRecords(source,"artifact",kit.project,kit.entries.map(entry=>entry.artifactId),signal),
 ]);
 if(tasks.some(task=>task.qa==="pending"||task.split==="heldout"||!sameReviewSnapshot(task.lineage,kit))||
  runs.some(run=>!sameReviewSnapshot(run.lineage,kit)||!run.task||!kit.scope.taskIds.includes(run.task))){
  throw new Error("Kit scope differs from the authorized task or run selection.");
 }
 const studyIds=[...new Set(runs.map(run=>run.study))];
 if(!exactKeys(studyIds,kit.basis.studies.map(row=>row.id)))throw new Error("The kit study selection does not match its runs.");
 const studies=await scopeRecords(source,"study",kit.project,studyIds,signal);
 if(studies.some(study=>study.lineage&&!sameReviewSnapshot(study.lineage,kit)))throw new Error("A kit study belongs to another snapshot.");
 const taskOwners=new Map<string,RecordMap["task"]>();
 for(const id of new Set(kit.entries.filter(entry=>entry.ownerKind==="task").map(entry=>entry.ownerId))){
  const task=await exactRecord(source,"task",kit.project,id,signal);
  if(!sameReviewSnapshot(task.lineage,kit)||task.split==="heldout"||task.qa==="pending")throw new Error("The owning task is unavailable.");
  taskOwners.set(id,task);
 }
 const artifacts=new Map(members.map(artifact=>[artifact.id,artifact]));
 for(const entry of kit.entries){
  const artifact=artifacts.get(entry.artifactId)!;
  const owner=entry.ownerKind==="dataset"?dataset:entry.ownerKind==="task"?taskOwners.get(entry.ownerId):runs.find(run=>run.id===entry.ownerId);
  if(!owner?.lineage||!sameSource(artifact.lineage,owner.lineage)||artifact.bytes!==entry.bytes||artifact.sha256!==entry.sha256||
     artifact.format!==mediaFormats[entry.mediaType])throw new Error("A kit file differs from its authorized record.");
  if(entry.ownerKind==="run"){
   const run=owner as RecordMap["run"], trace=run.traceDetail;
   if(artifact.traceRun!==owner.id||!trace||trace.artifactId!==artifact.id||trace.sha256!==artifact.sha256||trace.bytes!==artifact.bytes){
    throw new Error("A kit trajectory differs from its exact run attachment.");
   }
  }else if(artifact.traceRun||!(owner as Dataset|RecordMap["task"]).artifactIds?.includes(artifact.id)){
   throw new Error("A kit file differs from its authorized owner.");
  }
 }
 return {tasks,runs,artifacts};
}

export async function openReviewerKit(source:ResearchDataSource,dataset:Dataset,index:Artifact,signal:AbortSignal){
 if(!usableKitIndex(dataset,index))throw new Error("Kit index unavailable.");
 const raw=await source.download(index,signal);
 signal.throwIfAborted();
 const kit=reviewerKit.parse(JSON.parse(await raw.text()));
 checkIndex(kit,dataset,index);
 const scope=await resolveScope(source,kit,dataset,signal);
 return {kit,index,raw,...scope};
}
export type OpenReviewerKit=Awaited<ReturnType<typeof openReviewerKit>>;
export async function refreshReviewerKit(source:ResearchDataSource,selected:OpenReviewerKit,signal:AbortSignal){
 const {kit}=selected;
 const [dataset,index]=await Promise.all([
  exactRecord(source,"dataset",kit.project,kit.datasetId,signal),exactRecord(source,"artifact",kit.project,selected.index.id,signal),
 ]);
 if(index.sha256!==selected.index.sha256||index.bytes!==selected.index.bytes)throw new Error("The authorized kit changed. Open it again.");
 checkIndex(kit,dataset,index);
 return resolveScope(source,kit,dataset,signal);
}
