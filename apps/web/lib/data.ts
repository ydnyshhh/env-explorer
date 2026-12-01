import type { SupabaseClient } from "@supabase/supabase-js";
import { catalog,localEvidence,offline,schemas,type Catalog,type Kind,type LocalOrigin,type RecordMap,type Slug } from "./contracts";
import {allowLocalTrace,allowTrace,readApprovedTrace,readLocalTrace,verifyDigest,type TraceAccess} from "./trace-detail";

export type Filters={
 project?:Slug; id?:string; ids?:string[]; environment?:string; family?:string; split?:string; parent?:string;
 taskKey?:string; group?:string; sequence?:number; version?:string; status?:string; q?:string; page?:number;
 size?:number; sort?:"id"|"title"|"sequence"|"date"; desc?:boolean;
 evidence?:RecordMap["study"]["evidence"]; dateAvailable?:boolean; dateFrom?:string; dateThrough?:string;
 seed?:number; difficulty?:string; profile?:string; variant?:string; modelRoute?:string|null;
 termination?:string|null; grade?:boolean|null; completeness?:RecordMap["run"]["completeness"];
 taskSuccess?:boolean|null; world?:string; comparisonKind?:"recorded"|"reference"; configuration?:string;
};
export type Result<K extends Kind>={rows:RecordMap[K][];count:number};
export interface ResearchDataSource {
 list<K extends Kind>(kind:K,filters?:Filters,signal?:AbortSignal):Promise<Result<K>>;
 download(artifact:RecordMap["artifact"],signal?:AbortSignal):Promise<Blob>;
 traceAccess(run:RecordMap["run"]):TraceAccess|undefined;
}
type Item={kind:Kind;body:RecordMap[Kind]};
type DatasetMembers=Record<string,string[]>;
type TraceBundles=Record<string,string>;
export const hosted=process.env.NEXT_PUBLIC_EXPLORER_MODE==="hosted";

function canonical(value:unknown):string {
 return JSON.stringify(value,(_key,item:unknown)=>item&&typeof item==="object"&&!Array.isArray(item)?
  Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);
}

function index(body:RecordMap[Kind]) {
 const r=body as Partial<RecordMap["project"] & RecordMap["task"] & RecordMap["run"] & RecordMap["event"] & RecordMap["study"]>;
 return {project:r.project??r.slug,id:("key" in body?body.key:r.id)??r.slug,title:r.title??"",environment:r.environment,family:r.family,split:r.split,parent:"run" in body?r.run:r.study,taskKey:r.task,group:r.group,version:r.version,status:r.qa??r.status,sequence:r.sequence??0,
  date:r.date??null,dateAvailable:!!r.date,evidence:r.evidence,seed:r.seed,difficulty:r.difficulty,profile:r.profile,variant:r.variant,
  modelRoute:r.modelRoute??null,termination:r.termination??null,grade:r.validGrade??null,completeness:r.completeness,taskSuccess:r.taskSuccess??null,
  world:r.comparison?.world,comparisonKind:r.comparison?.kind,configuration:r.comparison?.configuration,
 };
}
const columns={
 project:"project_slug",id:"source_key",environment:"environment_key",family:"family",split:"split",parent:"parent_key",taskKey:"task_key",sequence:"sequence_no",
 version:"version_label",status:"status_label",group:"task_group",evidence:"evidence_label",dateAvailable:"date_available",seed:"seed_label",
 difficulty:"difficulty_label",profile:"profile_label",variant:"variant_label",modelRoute:"model_route",termination:"termination_label",grade:"grade_valid",
 completeness:"trace_coverage",taskSuccess:"task_success",world:"comparison_world",comparisonKind:"comparison_kind",configuration:"comparison_configuration",
} as const;
const orderColumns={id:"stable_source_key",title:"title_order",sequence:"sequence_no",date:"report_date"} as const;
const filterKeys=Object.keys(columns) as (keyof typeof columns)[];
function textOrder(a:unknown,b:unknown){return String(a)<String(b)?-1:String(a)>String(b)?1:0;}
function cleanSearch(q?:string){return q?.trim().replace(/[^\p{L}\p{N} _:/.-]/gu,"").slice(0,80).trim();}
function parse<K extends Kind>(kind:K,value:unknown):RecordMap[K] {
 return schemas[kind].parse(value) as RecordMap[K];
}
function checkProjection(item:Item){
 if ("project" in item.body && item.body.project==="offsec-gym" && (item.kind==="artifact"||item.kind==="task")) throw new Error("This projection type is unavailable for OffSecGym.");
 return item;
}

export class LocalDataSource implements ResearchDataSource {
 private readonly byKind=new Map<Kind,{body:RecordMap[Kind];meta:ReturnType<typeof index>}[]>();
 constructor(private readonly records:Item[],private readonly origins:Record<string,LocalOrigin>={},private readonly members:DatasetMembers={},private readonly traces:TraceBundles={}){
  const taskContext=new Map<string,RecordMap["task"]>();
  for(const item of records){
   if(item.kind!=="task")continue;
   const task=item.body as RecordMap["task"];
   taskContext.set(task.project+"/"+task.id,task);
  }
  for(const {kind,body} of records){
   const rows=this.byKind.get(kind)??[];
   const meta=index(body);
   if(kind==="run"&&meta.taskKey){
    const task=taskContext.get(meta.project+"/"+meta.taskKey);
    if(task)Object.assign(meta,{environment:task.environment,family:task.family,split:task.split,version:task.version});
   }
   rows.push({body,meta});
   this.byKind.set(kind,rows);
  }
 }
 origin(kind:Kind,project:Slug,id:string){return this.origins[kind+"/"+project+"/"+id];}
 datasetTaskIds(dataset:RecordMap["dataset"]){return this.members[dataset.project+"/"+dataset.id]??dataset.taskIds??[];}
 traceAccess(run:RecordMap["run"]){
  const digest=this.traces[run.project+"/"+run.id];
  if(!digest||!allowLocalTrace(run))return undefined;
  return {load:(signal:AbortSignal)=>readLocalTrace(run,digest,signal)};
 }
 static fromCatalog(value:unknown) {
  const c:Catalog=catalog.parse(value);
  return new LocalDataSource([
   ...c.projects.map(body=>({kind:"project" as const,body})),...c.environments.map(body=>({kind:"environment" as const,body})),
   ...c.studies.map(body=>({kind:"study" as const,body})),...c.datasets.map(body=>({kind:"dataset" as const,body})),...c.graphs.map(body=>({kind:"graph" as const,body})),
  ]);
 }
 static fromFile(value:unknown, base:LocalDataSource){
  return LocalDataSource.merge(offline.parse(value).records,base);
 }
 static fromResearch(value:unknown,base:LocalDataSource){
  const data=localEvidence.parse(value);
  return LocalDataSource.merge(data.records,base,data.origins,data.datasetMembers,data.traceBundles);
 }
 private static merge(records:{kind:Kind;body:unknown}[],base:LocalDataSource,origins:Record<string,LocalOrigin>={},members:DatasetMembers={},traces:TraceBundles={}){
  const merged=new Map(base.records.map(i=>[i.kind+"/"+index(i.body).project+"/"+index(i.body).id,i]));
  for(const {kind,body} of records){
   const item=checkProjection({kind,body:parse(kind,body)});
   const key=kind+"/"+index(item.body).project+"/"+index(item.body).id;
   const previous=merged.get(key);
   if(previous&&canonical(previous.body)===canonical(item.body))continue;
   if(previous&&kind!=="dataset")throw new Error("Offline record identity conflicts with an existing record.");
   merged.set(key,item);
  }
  for(const [dataset,ids] of Object.entries(members)){
   const slug=dataset.split("/")[0];
   if(!merged.has("dataset/"+dataset)||new Set(ids).size!==ids.length||ids.some(id=>!merged.has("task/"+slug+"/"+id))){
    throw new Error("The local dataset membership does not match the projected records.");
   }
  }
  for(const name of Object.keys(traces)){
   if(name.startsWith("offsec-gym/")||!merged.has("run/"+name))throw new Error("The local trace index does not match the projected runs.");
  }
  return new LocalDataSource([...merged.values()],{...base.origins,...origins},{...base.members,...members},{...base.traces,...traces});
 }
 async list<K extends Kind>(kind:K,f:Filters={}):Promise<Result<K>>{
  const q=cleanSearch(f.q)?.toLowerCase();
  const ids=f.ids?new Set(f.ids):undefined;
  const found=(this.byKind.get(kind)??[]).filter(({meta})=>
   filterKeys.every(k=>f[k]===undefined||meta[k]===f[k])&&
   (!f.dateFrom||meta.date!==null&&meta.date>=f.dateFrom)&&(!f.dateThrough||meta.date!==null&&meta.date<=f.dateThrough)&&
   (!ids||ids.has(String(meta.id)))&&(!q||[meta.id,meta.title,kind==="run"?undefined:meta.family].some(v=>v?.toLowerCase().includes(q))));
  const field=f.sort??"id";
  found.sort((a,b)=>{
   if(field==="date"&&(a.meta.date===null)!==(b.meta.date===null))return a.meta.date===null?1:-1;
   const cmp=field==="sequence"?a.meta.sequence-b.meta.sequence:textOrder(a.meta[field],b.meta[field]);
   return (f.desc?-cmp:cmp)||textOrder(a.meta.project,b.meta.project)||textOrder(a.meta.id,b.meta.id);
  });
  const size=Math.max(1,Math.min(f.size??25,100)),start=(Math.max(1,f.page??1)-1)*size;
  return {rows:found.slice(start,start+size).map(i=>i.body as RecordMap[K]),count:found.length};
 }
 async download():Promise<Blob>{throw new Error("Use the approved original export on disk for offline files.");}
}

export class SupabaseResearchDataSource implements ResearchDataSource {
 constructor(private readonly client:SupabaseClient,private readonly collectionId:string){}
 async list<K extends Kind>(kind:K,f:Filters={},signal?:AbortSignal):Promise<Result<K>>{
  const summary=kind==="task"&&!f.id;
  if(f.ids?.length===0)return {rows:[],count:0};
  if(f.ids&&f.ids.length>25)throw new Error("The hosted subset supports up to 25 explicitly selected task IDs.");
  const table=kind==="run"&&(f.environment||f.family||f.version||f.split)?"research_environment_runs":"research_records";
  let q=this.client.from(table).select(summary?"body:summary_body,preview_count":"body",{count:"exact"}).eq("collection_id",this.collectionId).eq("kind",kind);
  for(const key of filterKeys){
   const value=f[key];
   if(value===null)q=q.is(columns[key],null);
   else if(value!==undefined)q=q.eq(columns[key],key==="seed"?String(value):value);
  }
  if(f.ids?.length)q=q.in("source_key",f.ids);
  if(f.dateFrom)q=q.gte("report_date",f.dateFrom);
  if(f.dateThrough)q=q.lte("report_date",f.dateThrough);
  const search=cleanSearch(f.q)?.replace(/_/g,"\\_");
  if(search)q=q.or((kind==="run"?["source_key","title"]:["source_key","title","family"]).map(column=>column+".ilike.%"+search+"%").join(","));
  const size=Math.max(1,Math.min(f.size??25,100)),start=(Math.max(1,f.page??1)-1)*size;
  q=q.order(orderColumns[f.sort??"id"],{ascending:!f.desc,nullsFirst:false}).order("project_slug");
  if(f.sort&&f.sort!=="id")q=q.order("stable_source_key");
  q=q.order("id").range(start,start+size-1);
  if(signal)q=q.abortSignal(signal);
  const {data,error,count,status}=await q;
  if(status===416&&start>0)return {rows:[],count:(await this.list(kind,{...f,page:1},signal)).count};
  if(error)throw new Error("Research data request failed. Check your connection and collection access.");
  return {rows:(data??[]).map(item=>{
   const row=item as unknown as {body:unknown;preview_count?:number};
   const parsed=parse(kind,row.body);
   return summary?{...parsed,previewCount:row.preview_count}:parsed;
  }),count:count??0};
 }
 traceAccess(run:RecordMap["run"]){
  const detail=run.traceDetail;
  if(!detail||detail.run!==run.id||!allowTrace(run))return undefined;
  return {load:async(signal:AbortSignal)=>{
   const {rows,count}=await this.list("artifact",{project:run.project,id:detail.artifactId,size:1},signal);
   const artifact=rows[0];
   if(count!==1||!artifact||artifact.traceRun!==run.id||artifact.format!=="json"||
    artifact.sha256!==detail.sha256||artifact.bytes!==detail.bytes||
    !run.lineage||artifact.lineage?.snapshotId!==run.lineage.snapshotId||
    artifact.lineage.snapshotSha256!==run.lineage.snapshotSha256){
    throw new Error("Approved trace artifact is unavailable.");
   }
   signal.throwIfAborted();
   const blob=await this.readArtifact(artifact,signal);
   return readApprovedTrace(run,blob,signal);
  }};
 }
 private async readArtifact(a:RecordMap["artifact"],signal?:AbortSignal){
  const {data,error}=await this.client.storage.from(a.bucket).download(a.objectPath,{}, {signal,cache:"no-store"});
  if(error||!data)throw new Error("The artifact is unavailable, or access has expired.");
  if(data.size!==a.bytes)throw new Error("The downloaded file size differs from the approved record.");
  return data;
 }
 async download(a:RecordMap["artifact"],signal?:AbortSignal){
  const data=await this.readArtifact(a,signal);
  await verifyDigest(data,a.sha256);
  return data;
 }
}
