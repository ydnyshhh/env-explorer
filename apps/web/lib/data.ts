import type { SupabaseClient } from "@supabase/supabase-js";
import { catalog,localEvidence,offline,schemas,type Catalog,type Kind,type LocalOrigin,type RecordMap,type Slug } from "./contracts";

export type Filters={project?:Slug; id?:string; ids?:string[]; environment?:string; family?:string; split?:string; parent?:string; taskKey?:string; group?:string; sequence?:number; version?:string; status?:string; q?:string; page?:number; size?:number; sort?:"id"|"title"|"sequence"; desc?:boolean};
export type Result<K extends Kind>={rows:RecordMap[K][];count:number};
export interface ResearchDataSource {
 list<K extends Kind>(kind:K,filters?:Filters,signal?:AbortSignal):Promise<Result<K>>;
 download(artifact:RecordMap["artifact"]):Promise<Blob>;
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
 const r=body as Partial<RecordMap["project"] & RecordMap["task"] & RecordMap["run"] & RecordMap["event"]>;
 return {project:r.project??r.slug,id:("key" in body?body.key:r.id)??r.slug,title:r.title??"",environment:r.environment,family:r.family,split:r.split,parent:"run" in body?r.run:r.study,taskKey:r.task,group:r.group,version:r.version,status:r.qa??r.status,sequence:r.sequence??0};
}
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
  const taskEnvironments=new Map<string,string>();
  for(const item of records){
   if(item.kind!=="task")continue;
   const task=item.body as RecordMap["task"];
   taskEnvironments.set(task.project+"/"+task.id,task.environment);
  }
  for(const {kind,body} of records){
   const rows=this.byKind.get(kind)??[];
   const meta=index(body);
   if(kind==="run"&&meta.taskKey)meta.environment=taskEnvironments.get(meta.project+"/"+meta.taskKey);
   rows.push({body,meta});
   this.byKind.set(kind,rows);
  }
 }
 origin(kind:Kind,project:Slug,id:string){return this.origins[kind+"/"+project+"/"+id];}
 datasetTaskIds(dataset:RecordMap["dataset"]){return this.members[dataset.project+"/"+dataset.id]??dataset.taskIds??[];}
 traceBundle(project:Slug,run:string){return this.traces[project+"/"+run];}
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
  const q=f.q?.trim().toLowerCase();
  const ids=f.ids?.length?new Set(f.ids):undefined;
  const found=(this.byKind.get(kind)??[]).filter(({meta})=>
   (["project","id","environment","family","split","parent","taskKey","group","sequence","version","status"] as const).every(k=>f[k]===undefined||meta[k]===f[k])&&
   (!ids||ids.has(String(meta.id)))&&(!q||[meta.id,meta.title,meta.family].some(v=>v?.toLowerCase().includes(q))));
  const field=f.sort??"id";
  found.sort((a,b)=>{
   const cmp=field==="sequence"?a.meta.sequence-b.meta.sequence:String(a.meta[field]).localeCompare(String(b.meta[field]));
   return (f.desc?-cmp:cmp)||String(a.meta.id).localeCompare(String(b.meta.id));
  });
  const size=f.size??25,start=((f.page??1)-1)*size;
  return {rows:found.slice(start,start+size).map(i=>i.body as RecordMap[K]),count:found.length};
 }
 async download():Promise<Blob>{throw new Error("Use the approved original export on disk for offline files.");}
}

export class SupabaseResearchDataSource implements ResearchDataSource {
 constructor(private readonly client:SupabaseClient,private readonly collectionId:string){}
 async list<K extends Kind>(kind:K,f:Filters={},signal?:AbortSignal):Promise<Result<K>>{
  const summary=kind==="task"&&!f.id;
  const table=kind==="run"&&f.environment?"research_environment_runs":"research_records";
  let q=this.client.from(table).select(summary?"body:summary_body,preview_count":"body",{count:"exact"}).eq("collection_id",this.collectionId).eq("kind",kind);
  const columns={project:"project_slug",id:"source_key",environment:"environment_key",family:"family",split:"split",parent:"parent_key",taskKey:"task_key",sequence:"sequence_no",version:"version_label",status:"status_label"} as const;
  for(const key of Object.keys(columns) as (keyof typeof columns)[])if(f[key]!==undefined)q=q.eq(columns[key],f[key]);
  if(f.ids?.length)q=q.in("source_key",f.ids.slice(0,25));
  if(f.group)q=q.eq("body->>group",f.group);
  const search=f.q?.replace(/[^a-zA-Z0-9 _:/.-]/g,"").slice(0,80).trim().replace(/_/g,"\\_");
  if(search)q=q.or("source_key.ilike.%"+search+"%,title.ilike.%"+search+"%,family.ilike.%"+search+"%");
  const size=Math.max(1,Math.min(f.size??25,100)),start=((f.page??1)-1)*size;
  const order=f.sort==="title"?"title":f.sort==="sequence"?"sequence_no":"source_key";
  q=q.order(order,{ascending:!f.desc}).order("id").range(start,start+size-1);
  if(signal)q=q.abortSignal(signal);
  const {data,error,count}=await q;
  if(error)throw new Error("Research data request failed. Check your connection and collection access.");
  return {rows:(data??[]).map(item=>{
   const row=item as unknown as {body:unknown;preview_count?:number};
   const parsed=parse(kind,row.body);
   return summary?{...parsed,previewCount:row.preview_count}:parsed;
  }),count:count??0};
 }
 async download(a:RecordMap["artifact"]){
  const {data,error}=await this.client.storage.from(a.bucket).download(a.objectPath);
  if(error||!data)throw new Error("The artifact is unavailable, or access has expired.");
  if(data.size!==a.bytes)throw new Error("The downloaded file size differs from the approved record.");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",await data.arrayBuffer()));
  if(Array.from(digest,v=>v.toString(16).padStart(2,"0")).join("")!==a.sha256)throw new Error("The downloaded file checksum differs from the approved record.");
  return data;
 }
}
