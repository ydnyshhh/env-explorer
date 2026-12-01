import {localTrace,reviewTraceBundle,TRACE_BYTES_MAX,type LocalTrace,type RecordMap} from "./contracts";

export type TraceDetails={completeness:"complete"|"partial";events:LocalTrace["events"]};
export type TraceAccess={load(signal:AbortSignal):Promise<TraceDetails>};
type Run=RecordMap["run"];

export async function verifyDigest(blob:Blob,expected:string){
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()));
 if(Array.from(digest,v=>v.toString(16).padStart(2,"0")).join("")!==expected){
  throw new Error("The file checksum differs from the recorded digest.");
 }
}

export async function readLocalTrace(run:Run,digest:string,signal:AbortSignal):Promise<TraceDetails>{
 if(process.env.NEXT_PUBLIC_EXPLORER_MODE==="hosted")throw new Error("Local trace data is unavailable.");
 const response=await fetch("/__local/trace/"+digest,{cache:"no-store",signal});
 const length=Number(response.headers.get("content-length"));
 if(!response.ok||length>TRACE_BYTES_MAX)throw new Error("Local trace data is unavailable.");
 const blob=await response.blob();
 if(blob.size>TRACE_BYTES_MAX)throw new Error("Local trace exceeds its byte limit.");
 await verifyDigest(blob,digest);
 signal.throwIfAborted();
 const bundle=localTrace.parse(JSON.parse(await blob.text()));
 if(bundle.project!==run.project||bundle.run!==run.id)throw new Error("Trace belongs to a different run.");
 return {events:bundle.events,completeness:run.completeness==="complete"?"complete":"partial"};
}

export async function readApprovedTrace(run:Run,blob:Blob,signal:AbortSignal):Promise<TraceDetails>{
 const detail=run.traceDetail;
 if(!detail||blob.size!==detail.bytes||blob.size>TRACE_BYTES_MAX)throw new Error("Incorrect trace byte count.");
 await verifyDigest(blob,detail.sha256);
 signal.throwIfAborted();
 const bundle=reviewTraceBundle.parse(JSON.parse(await blob.text()));
 if(detail.run!==run.id||bundle.project!==run.project||bundle.run!==run.id||bundle.completeness!==detail.completeness||
  bundle.completeness!==run.completeness||bundle.events.length!==detail.eventCount||
  bundle.events[0].sequence!==detail.firstSequence||bundle.events.at(-1)?.sequence!==detail.lastSequence){
  throw new Error("Trace does not match the approved run and sequence range.");
 }
 return {
  completeness:bundle.completeness,
  events:bundle.events.map(({sequence,fields,excerpts,requestSequence})=>({
   sequence,fields:requestSequence===undefined?fields:[...fields,{label:"Request message",value:String(requestSequence)}],excerpts,
  })),
 };
}

export function allowTrace(run:Run){
 return run.project!=="offsec-gym"&&run.completeness!=="unavailable"&&run.validGrade===true&&
  ["completed","submitted","reference_replayed"].includes(run.sourceStatus)&&
  [null,"submitted","completed","has_final_env_response"].includes(run.termination);
}

export function matchesApprovedTraceArtifact(run:Run,artifact:RecordMap["artifact"]){
 const detail=run.traceDetail;
 return !!detail&&detail.run===run.id&&allowTrace(run)&&artifact.project===run.project&&
  artifact.id===detail.artifactId&&artifact.traceRun===run.id&&artifact.format==="json"&&
  artifact.sha256===detail.sha256&&artifact.bytes===detail.bytes&&!!run.lineage&&
  artifact.lineage?.snapshotId===run.lineage.snapshotId&&artifact.lineage.snapshotSha256===run.lineage.snapshotSha256;
}

export function allowLocalTrace(run:Run){
 // The local M17 importer indexes policy windows and matched action summaries
 // only for submitted assignments with a valid grade and full reward.
 return allowTrace(run)||(run.project==="policy-shift"&&run.study==="local-policy-m17"&&run.completeness==="partial"&&
  run.validGrade===true&&run.termination==="submitted");
}
