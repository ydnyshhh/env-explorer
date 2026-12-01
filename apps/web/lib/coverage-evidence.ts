import type {RecordMap,Slug} from "./contracts";
import type {ResearchDataSource} from "./data";
import {isQualityArtifactId,matchesQualityAttachment} from "./quality-contract";
import {usableKitIndex} from "./reviewer-kit";
import {isReviewerKitIndex} from "./routing";
import {matchesApprovedTraceArtifact} from "./trace-detail";

const recordPageSize=50;
const runLimit=500;
const datasetLimit=250;
const indexedFileLimit=250;

async function readInventory<K extends "run"|"dataset">(
 source:ResearchDataSource,kind:K,project:Slug,limit:number,signal:AbortSignal,
){
 const first=await source.list(kind,{project,size:recordPageSize},signal);
 const target=Math.min(limit,first.count);
 const rows=[...first.rows];
 for(let page=2;(page-1)*recordPageSize<target;page++){
  signal.throwIfAborted();
  const next=await source.list(kind,{project,size:recordPageSize,page},signal);
  if(next.count!==first.count)throw new Error("Collection coverage changed while reading records.");
  rows.push(...next.rows);
 }
 if(rows.length!==target||new Set(rows.map(row=>row.id)).size!==target||rows.some(row=>row.project!==project)){
  throw new Error("Collection coverage inventory could not be verified.");
 }
 return {rows,bounded:target<first.count};
}

export type ReferenceCoverage={count:number;bounded:boolean};

async function readArtifactReferences(source:ResearchDataSource,project:Slug,ids:string[],signal:AbortSignal){
 const artifacts=new Map<string,RecordMap["artifact"]>();
 for(let offset=0;offset<ids.length;offset+=25){
  signal.throwIfAborted();
  const scope=ids.slice(offset,offset+25);
  const page=await source.list("artifact",{project,ids:scope,size:25},signal);
  for(const item of page.rows){
   if(item.project!==project||!scope.includes(item.id)||artifacts.has(item.id)){
    throw new Error("Collection file references could not be verified.");
   }
   artifacts.set(item.id,item);
  }
 }
 return artifacts;
}

export async function readReplayCoverage(source:ResearchDataSource,project:Slug,signal:AbortSignal):Promise<ReferenceCoverage>{
 const inventory=await readInventory(source,"run",project,runLimit,signal);
 const ids=[...new Set(inventory.rows.flatMap(run=>run.traceDetail?[run.traceDetail.artifactId]:[]))];
 const artifacts=await readArtifactReferences(source,project,ids,signal);
 const count=inventory.rows.filter(run=>{
  const artifact=run.traceDetail&&artifacts.get(run.traceDetail.artifactId);
  return !!artifact&&matchesApprovedTraceArtifact(run,artifact);
 }).length;
 return {count,bounded:inventory.bounded};
}

export async function readDatasetReferenceCoverage(source:ResearchDataSource,project:Slug,signal:AbortSignal){
 const inventory=await readInventory(source,"dataset",project,datasetLimit,signal);
 const ids=[...new Set(inventory.rows.flatMap(dataset=>dataset.lineage?dataset.artifactIds??[]:[])
  .filter(id=>isQualityArtifactId(id)||isReviewerKitIndex(id)))].sort();
 const artifacts=await readArtifactReferences(source,project,ids.slice(0,indexedFileLimit),signal);
 const reports=new Set<string>(),kits=new Set<string>();
 for(const dataset of inventory.rows){
  for(const id of dataset.artifactIds??[]){
   const artifact=artifacts.get(id);
   if(!artifact)continue;
   if(matchesQualityAttachment(dataset,artifact))reports.add(id);
   if(usableKitIndex(dataset,artifact))kits.add(id);
  }
 }
 const bounded=inventory.bounded||ids.length>indexedFileLimit;
 return {reports:{count:reports.size,bounded},kits:{count:kits.size,bounded}};
}
