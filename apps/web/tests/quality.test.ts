import assert from "node:assert/strict";
import test from "node:test";
import rawCatalog from "../lib/public-catalog.json";
import rawEvidence from "../lib/quality-evidence.json";
import {catalog,type RecordMap} from "../lib/contracts";
import type {ResearchDataSource} from "../lib/data";
import {coverageForMembership,parseQualityEvidence,scopedQualityChecks,verifyQualityProject} from "../lib/quality";
import {approvedQualityReport,loadQualityReport,validateQualityReport,type QualityReport} from "../lib/quality-contract";

const sourceCatalog=catalog.parse(rawCatalog);
const policy=sourceCatalog.projects.find(project=>project.slug==="policy-shift")!;
const lineage={sourceCheckout:"a".repeat(40),snapshotSha256:"b".repeat(64),snapshotId:"fictional-snapshot"};
const project="synthetic-workspace-gym";
const id="review-qa-v1-format-check";

function fixture(){
 const report:QualityReport={schemaVersion:"reviewer-qa/1.0",reportId:"format-check",project,datasetId:"fixture-dataset",...lineage,checks:[{
  id:"zero-rows",dimension:"task_correctness",title:"Fixture output rows",method:"Count fixture rows.",status:"fail",protocol:null,
  population:"One invented task.",limitations:"Fictional evidence for contract tests.",taskId:"fixture-task",
  metric:{group:"fixture",label:"Accepted rows",unit:"fraction",value:0,numerator:0,denominator:1},
 }]};
 const blob=new Blob([JSON.stringify(report)]);
 const sha256="c".repeat(64);
 const dataset={id:report.datasetId,project,artifactIds:[id],taskIds:["fixture-task"],lineage} as RecordMap["dataset"];
 const artifact={id,project,format:"json",bytes:blob.size,sha256,lineage:{...lineage,artifactSha256:sha256}} as RecordMap["artifact"];
 const task={id:"fixture-task",project,split:"showcase",lineage:{...lineage}} as RecordMap["task"];
 return {report,blob,dataset,artifact,task};
}

test("pinned evidence preserves versioned results and suppresses all claims on revision drift",async()=>{
 assert.ok(await verifyQualityProject(policy));
 const revised={...policy,sha:"f".repeat(40)};
 assert.equal(await verifyQualityProject(revised),false);
 assert.deepEqual(scopedQualityChecks(policy.slug,await verifyQualityProject(revised)),[]);
 const legacy=scopedQualityChecks(policy.slug,true,"policyshift-v1");
 assert.equal(legacy.find(check=>check.id==="legacy-q14")?.status,"pending");
 assert.ok(legacy.every(check=>!check.metric));
 const procedural=scopedQualityChecks(policy.slug,true,"policyshift-procedural-v2");
 const scripted=procedural.find(check=>check.id==="procedural-fixtures")!;
 assert.equal(scripted.evidenceKind,"scripted_qa");
 assert.equal(scripted.metric?.denominator,120);
 assert.equal(procedural.find(check=>check.id==="medium-model")?.evidenceKind,"public_aggregate");
 assert.deepEqual(scopedQualityChecks(policy.slug,true,"fictional-version"),[]);
 assert.deepEqual(scopedQualityChecks(policy.slug,true,undefined,sourceCatalog.environments.find(env=>env.project===project)),[]);
});

test("public inventory validates known scopes, duplicate identities and evidence distinctions",()=>{
 const manifest=parseQualityEvidence(rawEvidence,sourceCatalog);
 assert.deepEqual(manifest.projects.map(project=>project.checks.length),[9,8,7,5,1]);
 const offsec=manifest.projects.find(project=>project.project==="offsec-gym")!;
 assert.equal(offsec.checks.find(check=>check.id==="ranges-control")?.metric?.value,0);
 assert.equal(offsec.checks.find(check=>check.id==="ranges-infeasible")?.metric?.value,null);
 assert.equal(offsec.checks.find(check=>check.id==="ranges-infeasible")?.status,"not_applicable");
 assert.equal(new Set(manifest.projects.flatMap(project=>project.checks.map(check=>check.dimension))).size,11);
 const raw=structuredClone(rawEvidence);
 const checks:(typeof raw.projects)[number]["checks"][number][]=raw.projects[0].checks;
 checks[0].status="pass";
 assert.throws(()=>parseQualityEvidence(raw,sourceCatalog));
 checks[0].status="documented_only";
 checks[0].sources[0].path="docs/../fixture.md";
 assert.throws(()=>parseQualityEvidence(raw,sourceCatalog));
 checks[0].sources[0].path="docs/evaluation.md";
 checks.push({...checks[0]});
 assert.throws(()=>parseQualityEvidence(raw,sourceCatalog),/duplicate check/);
 checks.pop();
 checks[0].version="fictional-version";
 assert.throws(()=>parseQualityEvidence(raw,sourceCatalog),/unknown project scope/);
});

test("approved QA keeps zero distinct, rejects impossible fractions and requires the exact receipt",()=>{
 const {report,dataset,artifact}=fixture();
 assert.equal(validateQualityReport(report,dataset,artifact).checks[0].metric?.value,0);
 report.checks[0].metric={...report.checks[0].metric!,value:null,numerator:null,denominator:0,missingReason:"No eligible rows"};
 const verified=validateQualityReport(report,dataset,artifact);
 assert.equal(verified.checks[0].metric?.value,null);
 assert.equal(verified.checks[0].metric?.denominator,0);
 assert.throws(()=>validateQualityReport(report,dataset,{...artifact,project:"policy-shift"}),/unavailable/);
 assert.throws(()=>validateQualityReport(report,dataset,{...artifact,lineage:{...artifact.lineage!,artifactSha256:"0".repeat(64)}}),/unavailable/);
 assert.throws(()=>validateQualityReport({...report,datasetId:"fixture-dataset-2"},dataset,artifact),/differs/);
 report.checks[0].metric.value=0;
 assert.equal(approvedQualityReport.safeParse(report).success,false);
});

test("approved QA reads one scoped artifact, verifies current task access, and stops on cancellation",async()=>{
 const {dataset,artifact,blob,task}=fixture();
 const calls:string[]=[];
 let released=false;
 const controller=new AbortController();
 const source={
  list:async(kind:string,query:unknown)=>{
   calls.push(kind);
   assert.deepEqual(query,kind==="artifact"?{id,project,size:1}:{ids:["fixture-task"],project,size:25});
   return {rows:kind==="artifact"?[artifact]:(released?[]:[task]),count:kind==="artifact"||!released?1:0};
  },
  download:async()=>{calls.push("download");return blob;},
 } as unknown as ResearchDataSource;
 await assert.rejects(loadQualityReport(source,dataset,"unrelated-json",controller.signal),/unavailable/);
 assert.deepEqual(calls,[]);
 assert.equal((await loadQualityReport(source,dataset,id,controller.signal)).report.checks[0].taskId,task.id);
 assert.deepEqual(calls,["artifact","download","task"]);
 released=true;
 await assert.rejects(loadQualityReport(source,dataset,id,controller.signal),/task is unavailable/);
 released=false;
 task.lineage!.snapshotId="fixture-stale-snapshot";
 await assert.rejects(loadQualityReport(source,dataset,id,controller.signal),/task is unavailable/);
 task.lineage!.snapshotId=lineage.snapshotId;
 source.download=async()=>{controller.abort();return blob;};
 await assert.rejects(loadQualityReport(source,dataset,id,controller.signal),{name:"AbortError"});
});

test("membership counts use only the inspected eligible records and label bounded coverage",()=>{
 const {task}=fixture();
 const heldout={...task,id:"fixture-heldout",split:"heldout"} as const;
 const unselected={...task,id:"unselected"};
 const wrongProject={...task,id:"wrong-project",project:"policy-shift"} as const;
 assert.deepEqual(coverageForMembership([task.id,task.id,heldout.id,wrongProject.id],project,{rows:[task,task,heldout,unselected,wrongProject]}),{
  visible:1,sampled:false,splits:[["showcase",1]],
 });
 const largeMembership=[task.id,...Array.from({length:388},(_,index)=>`fixture-${index}`),unselected.id];
 assert.deepEqual(coverageForMembership(largeMembership,project,{rows:[task,unselected]}),{visible:1,sampled:true,splits:[["showcase",1]]});
 assert.equal(coverageForMembership([],project,undefined).visible,undefined);
});
