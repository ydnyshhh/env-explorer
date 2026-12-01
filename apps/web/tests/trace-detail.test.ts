import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import type {SupabaseClient} from "@supabase/supabase-js";
import {LocalDataSource,SupabaseResearchDataSource} from "../lib/data";
import {dataset,localTrace,reviewTraceBundle,type RecordMap,type ReviewLineage} from "../lib/contracts";
import {readApprovedTrace} from "../lib/trace-detail";

const source={path:"README.md",start:1};
const project="synthetic-workspace-gym" as const;
const lineage:ReviewLineage={
 schemaVersion:"1.0",snapshotId:"toy-snapshot",snapshotSha256:"a".repeat(64),artifactId:"toy-attachment",
 artifactSha256:"b".repeat(64),sourceCheckout:"c".repeat(40),protocol:"format-report",
 projectionVersion:"prepare-review/1.0",
};
const sequence=[11,19];
const events=sequence.map((position,index)=>({
 sequence:position,category:index?"Tool result":"Tool call",summary:"Toy report heading",
 outcome:null,elapsed:null,timestamp:null,fields:[],
 excerpts:[{label:index?"Tool result":"Tool arguments",text:index?"Header A":"Toy report",truncated:false}],
 ...(index?{requestSequence:sequence[0]}:{}),
}));
const payload={schemaVersion:"1.0",projectionVersion:"review-trace/1.0",project,run:"toy-run",completeness:"partial",events};
const encode=(value:unknown)=>JSON.stringify(value);
const digest=(text:string)=>createHash("sha256").update(text).digest("hex");
const text=encode(payload);
const run:RecordMap["run"]={
 project,id:"toy-run",source,title:"Toy run",study:"toy-study",task:null,status:"completed",sourceStatus:"completed",
 termination:"has_final_env_response",validGrade:true,completeness:"partial",metrics:[],lineage,
 traceDetail:{
  schemaVersion:"1.0",run:"toy-run",artifactId:"toy-attachment",sha256:digest(text),bytes:Buffer.byteLength(text),
  firstSequence:sequence[0],lastSequence:sequence[1],eventCount:2,completeness:"partial",projectionVersion:"review-trace/1.0",
 },
};
const artifact:RecordMap["artifact"]={
 project,id:"toy-attachment",source,title:"Toy trace",bucket:"research-artifacts",
 objectPath:`approved/review/${"a".repeat(64)}/${digest(text)}.json`,
 sha256:digest(text),bytes:Buffer.byteLength(text),format:"json",traceRun:run.id,lineage,
};

test("authorized local and hosted traces yield the same permitted fields",async t=>{
 let downloads=0;
 const fakeApi={
  from(table:string){
   assert.equal(table,"research_records");
   const query={
    select:()=>query,eq:()=>query,order:()=>query,range:()=>query,abortSignal:()=>query,
    then:(resolve:(data:{data:{body:typeof artifact}[];count:number;error:null})=>void)=>resolve({data:[{body:artifact}],count:1,error:null}),
   };
   return query;
  },
  storage:{from(bucket:string){
   assert.equal(bucket,"research-artifacts");
   return {download:async(path:string,_options:unknown,{signal}:{signal:AbortSignal})=>{
    assert.equal(path,artifact.objectPath);signal.throwIfAborted();downloads++;
    return {data:new Blob([text]),error:null};
   }};
  }},
 } as unknown as SupabaseClient;
 const hosted=new SupabaseResearchDataSource(fakeApi,"review");
 const signal=new AbortController().signal;
 const remote=await hosted.traceAccess(run)?.load(signal);
 assert.equal(downloads,1);
 assert.equal(remote?.completeness,"partial");
 assert.equal(remote?.events[1].fields[0].value,String(sequence[0]));
 const localText=encode({project,run:run.id,events:remote?.events});
 const localHash=digest(localText);
 const local=new LocalDataSource([{kind:"run",body:run}],{},{},{[project+"/"+run.id]:localHash});
 const request=t.mock.method(globalThis,"fetch",async(path:unknown)=>{
  assert.equal(path,"/__local/trace/"+localHash);
  return new Response(localText);
 });
 const localDetails=await local.traceAccess(run)?.load(signal);
 assert.equal(request.mock.callCount(),1);
 assert.deepEqual(localDetails,remote);
 assert.equal(hosted.traceAccess({...run,traceDetail:undefined}),undefined);
 assert.equal(hosted.traceAccess({...run,sourceStatus:"failed"}),undefined);
 assert.equal(hosted.traceAccess({...run,project:"offsec-gym"}),undefined);
});

test("checksum, run, sequence range and cancellation are verified",async()=>{
 const signal=new AbortController().signal;
 await assert.rejects(readApprovedTrace(run,new Blob([text.replace("Header A","Header B")]),signal),/checksum/);
 await assert.rejects(readApprovedTrace({...run,id:"another-run"},new Blob([text]),signal),/sequence range/);
 await assert.rejects(readApprovedTrace({...run,traceDetail:{...run.traceDetail!,lastSequence:18}},new Blob([text]),signal),/sequence range/);
 const controller=new AbortController();
 controller.abort();
 await assert.rejects(readApprovedTrace(run,new Blob([text]),controller.signal),{name:"AbortError"});
 assert.equal(reviewTraceBundle.safeParse({...payload,events:[...events].reverse()}).success,false);
 assert.equal(reviewTraceBundle.safeParse({...payload,events:[...events.slice(0,1),{...events[1],requestSequence:13}]}).success,false);
});

test("action ledger receipts belong to the exact local PolicyShift assignment",()=>{
 const actionOrigin={path:"artifacts/example/actions.jsonl",sha256:"a".repeat(64),checkout:"c".repeat(40),
  line:13,assignmentId:"example-assignment",tick:2};
 const local={project:"policy-shift",run:"m17-example-assignment",events:[{sequence:4,fields:[],excerpts:[],actionOrigin}]};
 assert.deepEqual(localTrace.parse(local).events[0].actionOrigin,actionOrigin);
 assert.equal(localTrace.safeParse({...local,project}).success,false);
 assert.equal(localTrace.safeParse({...local,run:"m17-other-assignment"}).success,false);
 assert.equal(reviewTraceBundle.safeParse({...payload,events:[{...events[0],actionOrigin},events[1]]}).success,false);
});

test("an unauthorized artifact lookup cannot issue a Storage request",async()=>{
 let storageCalled=false;
 const query={
  select:()=>query,eq:()=>query,order:()=>query,range:()=>query,abortSignal:()=>query,
  then:(resolve:(value:{data:unknown[];count:number;error:null})=>void)=>resolve({data:[],count:0,error:null}),
 };
 const remote=new SupabaseResearchDataSource({
  from:()=>query,storage:{from:()=>{storageCalled=true;}},
 } as unknown as SupabaseClient,"review");
 const available=remote.traceAccess(run);
 assert.ok(available);
 await assert.rejects(available.load(new AbortController().signal),/unavailable/);
 assert.equal(storageCalled,false);
});

test("reviewer dataset contracts bound the selected membership subset",()=>{
 const body={project,id:"toy-dataset",source,title:"Toy selection",population:"390 documented formatting items",
  qualification:"Explicitly selected examples"};
 for(const count of [0,1,25,26,390]){
  const result=dataset.safeParse({...body,taskIds:Array.from({length:count},(_,i)=>"task-"+i)});
  assert.equal(result.success,count<=25);
 }
});
