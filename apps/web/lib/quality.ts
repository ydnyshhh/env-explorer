import {z} from "zod";
import {slugs,slugSchema,source,type Catalog,type RecordMap,type Slug} from "./contracts";
import {qualityCheckFields,qualityKey} from "./quality-contract";
import rawEvidence from "./quality-evidence.json";

type Project=Pick<RecordMap["project"],"slug"|"sha">;
type Environment=Pick<RecordMap["environment"],"project"|"version"|"key">;
const sourceReference=z.strictObject({path:source.shape.path.max(220),start:source.shape.start,end:z.number().int().positive().max(100_000)}).refine(ref=>
 ref.end>=ref.start&&ref.end-ref.start<100&&ref.path.split("/").every(segment=>segment&&segment!=="."&&segment!==".."&&segment.trim()===segment));
const publicQualityCheck=z.strictObject({
 ...qualityCheckFields,
 evidenceKind:z.enum(["documented_contract","scripted_qa","public_aggregate"]),
 version:z.string().min(1).max(120),environmentKey:qualityKey.optional(),studyId:qualityKey.optional(),
 sources:z.array(sourceReference).min(1).max(6),
}).refine(check=>check.evidenceKind!=="documented_contract"||(!check.metric&&
 ["documented_only","pending","not_evaluated","not_applicable"].includes(check.status)));
const evidenceSchema=z.strictObject({
 schemaVersion:z.literal("quality-evidence/1.0"),
 projects:z.array(z.strictObject({project:slugSchema,revisionSha256:z.string().regex(/^[a-f0-9]{64}$/),
  checks:z.array(publicQualityCheck).min(1).max(40),})).length(slugs.length),
});
export type PublicQualityCheck=z.infer<typeof publicQualityCheck>;

export function parseQualityEvidence(value:unknown,catalog?:Pick<Catalog,"projects"|"environments"|"studies">){
 const manifest=evidenceSchema.parse(value);
 for(const [i,entry] of manifest.projects.entries()){
  if(entry.project!==slugs[i]||new Set(entry.checks.map(check=>check.id)).size!==entry.checks.length){
   throw new Error("Unexpected quality project order or duplicate check.");
  }
  if(catalog&&catalog.projects.filter(project=>project.slug===entry.project).length!==1){
   throw new Error("Quality evidence project is absent from the catalog.");
  }
  for(const check of entry.checks){
   const matching=catalog?.environments.filter(env=>env.project===entry.project&&env.version===check.version);
   if((check.environmentKey&&!check.environmentKey.startsWith(entry.project+":"))||
      (catalog&&(!matching?.length||(check.environmentKey&&!matching.some(env=>env.key===check.environmentKey))||
       (check.studyId&&!catalog.studies.some(study=>study.id===check.studyId&&study.project===entry.project))))) {
    throw new Error("Quality evidence refers to an unknown project scope or study.");
   }
  }
 }
 return manifest;
}

export const qualityEvidence=parseQualityEvidence(rawEvidence);
const entries=new Map(qualityEvidence.projects.map(entry=>[entry.project,entry]));

export async function verifyQualityProject(project:Project){
 const pin=entries.get(project.slug)?.revisionSha256;
 if(!pin||!globalThis.crypto?.subtle||!/^[a-f0-9]{40}$/.test(project.sha))return false;
 try{
  const hash=new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(project.sha)));
  return Array.from(hash,byte=>byte.toString(16).padStart(2,"0")).join("")===pin;
 }catch{return false;}
}

export function scopedQualityChecks(project:Slug,verified:boolean,version?:string,environment?:Environment){
 if(!verified||(environment&&environment.project!==project))return [];
 return (entries.get(project)?.checks??[]).filter(check=>
  (!version||check.version===version)&&(!environment||check.version===environment.version)&&
  (!check.environmentKey||check.environmentKey===environment?.key));
}

export function coverageForMembership(membership:readonly string[],project:Slug,tasks:{rows:RecordMap["task"][]}|undefined){
 if(!tasks)return {visible:undefined,sampled:undefined,splits:undefined};
 const selected=[...new Set(membership)];
 const inspected=new Set(selected.slice(0,25));
 const visible=new Set<string>();
 const splits=new Map<string,number>();
 for(const task of tasks.rows){
  if(task.project!==project||task.split==="heldout"||!inspected.has(task.id)||visible.has(task.id))continue;
  visible.add(task.id);
  const split=task.split??"Unspecified";
  splits.set(split,(splits.get(split)??0)+1);
 }
 return {visible:visible.size,sampled:selected.length>25,splits:[...splits]};
}
