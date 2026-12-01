import assert from "node:assert/strict";
import test from "node:test";
import {catalog,schemas,type RecordMap,type Slug} from "../lib/contracts";
import publicCatalog from "../lib/public-catalog.json";
import {gradeLabel,metricAvailability,metricText} from "../lib/routing";
import {
 anatomyEvents,anatomyStage,anatomyStages,matchesTaskRun,recordedSubmission,runEvidenceKind,
 taskAnatomyContract,taskInterface,taskRecordKey,uniqueAnatomyRecord,verifyAnatomyGuide,visibleAnatomyFiles,
} from "../lib/task-anatomy";

const registry=catalog.parse(publicCatalog);
const source={path:"README.md",start:1};
function example(project:Slug, environmentId:string, version?:string){
 const environment=registry.environments.find(row=>row.project===project&&row.id===environmentId&&(!version||row.version===version));
 assert.ok(environment);
 const info=registry.projects.find(row=>row.slug===project);
 assert.ok(info);
 const task=schemas.task.parse({project,id:"sample-task",title:"Synthetic formatting example",environment:environment.key,
  family:environment.family,version:environment.version,seed:0,difficulty:null,split:"showcase",variant:null,qa:"not_evaluated",
  prompt:"Use the synthetic sample inputs.",observation:"An empty report.",evaluation:"Check formatting.",source,previews:[],artifactIds:[]});
 return {task,environment,project:info};
}
const swg=example("synthetic-workspace-gym","monthly_segment_report");
const run=schemas.run.parse({project:swg.task.project,id:"sample-run",title:"Synthetic run",study:"sample-study",task:swg.task.id,
 status:"completed",sourceStatus:"completed",termination:"submitted",validGrade:true,completeness:"partial",metrics:[],source});

test("the task lifecycle has five stable stages and validates record selectors",()=>{
 assert.deepEqual(anatomyStages.map(stage=>stage.id),["specification","initial-state","execution","final-state","evaluation"]);
 assert.equal(anatomyStage("initial-state")?.boundary,"Agent view");
 assert.equal(anatomyStage("unexpected"),undefined);
 assert.equal(taskRecordKey("run:1/a-b.6_"),"run:1/a-b.6_");
 assert.equal(taskRecordKey("x".repeat(201)),undefined);
 assert.equal(taskRecordKey("run?other=1"),undefined);
});

test("anatomy matches exact project, versioned environment key and version",async()=>{
 const {task,environment,project}=swg;
 const reviewed=await verifyAnatomyGuide(project);
 assert.equal(reviewed,true);
 const contract=taskAnatomyContract(task,environment,project,reviewed);
 assert.match(contract?.stages.execution.text??"",/list, read, write and append visible files/);
 assert.match(contract?.stages["final-state"].text??"",/outputs\/report\.json/);
 assert.equal(taskAnatomyContract({...task,version:"unknown"},environment,project,reviewed),undefined);
 assert.equal(taskAnatomyContract({...task,environment:"wrong-key"},environment,project,reviewed),undefined);
 assert.equal(taskAnatomyContract({...task,project:"policy-shift"},environment,project,reviewed),undefined);
 const later={...project,sha:"0".repeat(40)};
 const laterReviewed=await verifyAnatomyGuide(later);
 assert.equal(laterReviewed,false);
 assert.equal(taskAnatomyContract(task,environment,later,laterReviewed)?.stages.execution.text,environment.io);
});

test("documentation reflects the PolicyShift versions and RewardHack track boundaries",async()=>{
 async function contract({task,environment,project}:ReturnType<typeof example>){
  return taskAnatomyContract(task,environment,project,await verifyAnatomyGuide(project));
 }
 const legacy=example("policy-shift","scope_revision","policyshift-v1");
 const current=example("policy-shift","scope_revision","policyshift-procedural-v2");
 const legacyContract=await contract(legacy);
 const currentContract=await contract(current);
 assert.equal(legacyContract?.stages.evaluation.source.path,"docs/evaluation.md");
 assert.equal(currentContract?.stages.evaluation.source.path,current.environment.source.path);
 const output=example("rewardhack-gym","code/schema-preservation");
 const enterprise=example("rewardhack-gym","employee-offboarding-v1");
 assert.match((await contract(output))?.stages.execution.text??"",/code or mathematical response/);
 assert.match((await contract(enterprise))?.stages.execution.text??"",/controller applies the template’s scoped business actions/);
 const range=example("offsec-gym","health_check");
 assert.equal(await contract(range),undefined);
});

test("the downloadable task interface pins its source and leaves unsupported claims unset",()=>{
 const {task,environment,project}=swg;
 const reviewed=taskAnatomyContract(task,environment,project,true);
 assert.ok(reviewed);
 const contract=taskInterface(task,reviewed);
 assert.equal(contract.reset.seed,0);
 assert.equal(contract.identity.sourceRevision,project.sha);
 assert.match(contract.actions?.description??"",/bounded workspace commands/);
 assert.equal(contract.qualification.trainingReadiness,null);
 assert.equal(contract.transition,null);
 assert.ok(!JSON.stringify(contract).includes(task.prompt));
 const unreviewed=taskAnatomyContract(task,environment,project,false);
 assert.ok(unreviewed);
 assert.equal(taskInterface(task,unreviewed).actions,null);
});

test("anatomy run and event selection rejects wrong scope and ambiguous identities",()=>{
 const selected=(r:RecordMap["run"])=>r.id===run.id&&matchesTaskRun(swg.task,r);
 assert.equal(uniqueAnatomyRecord<"run">({rows:[run],count:1},selected),run);
 assert.equal(uniqueAnatomyRecord<"run">({rows:[run,run],count:2},selected),undefined);
 assert.equal(uniqueAnatomyRecord<"run">({rows:[run],count:2},selected),undefined);
 assert.equal(uniqueAnatomyRecord<"run">({rows:[{...run,task:"another"}],count:1},selected),undefined);
 assert.equal(uniqueAnatomyRecord<"run">({rows:[{...run,project:"policy-shift"}],count:1},selected),undefined);
 const event=schemas.event.parse({project:run.project,id:"sample-event",run:run.id,sequence:0,category:"Setup",summary:"Fixture opened.",elapsed:0,timestamp:null,outcome:null,source});
 assert.deepEqual(anatomyEvents(run,[event]),[event]);
 assert.deepEqual(anatomyEvents(run,[{...event,run:"unrelated"}]),[]);
 assert.deepEqual(anatomyEvents(run,[{...event,project:"policy-shift"}]),[]);
 assert.deepEqual(anatomyEvents(run,[event,{...event,id:"other-event"}]),[]);
});

test("initial files use approved split or bound demonstration fields",()=>{
 const previews=[{path:"inputs/sample.txt",text:"Visible fixture input.",bytes:22}];
 const task={...swg.task,previews};
 assert.equal(visibleAnatomyFiles(task,"Reviewer evidence"),previews);
 assert.deepEqual(visibleAnatomyFiles({...task,split:"heldout"},"Reviewer evidence"),[]);
 assert.deepEqual(visibleAnatomyFiles({...task,split:null},"Reviewer evidence"),[]);
 const demonstration=schemas.task.parse({...task,split:null,
  workspaceDemo:{schemaVersion:"1.0",manifestSha256:"0".repeat(64),policySha256:"269a72d15ce5d3a6e4d54edf3c928f945b2aca79adab4e2aca41cb072df69b4e"},
  lineage:{schemaVersion:"1.0",snapshotId:"toy-snapshot",snapshotSha256:"2".repeat(64),artifactId:"toy-source",artifactSha256:"0".repeat(64),
   sourceCheckout:swg.project.sha,protocol:"toy-format-v1",projectionVersion:"prepare-review/1.0"},
 });
 assert.deepEqual(visibleAnatomyFiles(demonstration,"Reviewer evidence",swg.project.sha),previews);
 assert.deepEqual(visibleAnatomyFiles({...demonstration,workspaceDemo:{...demonstration.workspaceDemo!,policySha256:"1".repeat(64)}},"Reviewer evidence",swg.project.sha),[]);
 assert.deepEqual(visibleAnatomyFiles(demonstration,"Reviewer evidence","0".repeat(40)),[]);
 assert.deepEqual(visibleAnatomyFiles({...demonstration,lineage:undefined},"Approved offline evidence"),[]);
 assert.deepEqual(visibleAnatomyFiles({...demonstration,lineage:undefined},"Local evidence"),previews);
});

test("recorded submission and grade meanings remain independent from trace coverage",()=>{
 assert.equal(recordedSubmission(run),"Submitted");
 assert.equal(recordedSubmission({...run,termination:"stopped"}),"Unsubmitted");
 assert.equal(recordedSubmission({...run,termination:"token_limit",completeness:"unavailable"}),"No submission confirmed by this run record");
 assert.equal(runEvidenceKind({...run,sourceStatus:"reference_replayed"}),"Scripted reference outcome");
 assert.equal(runEvidenceKind({...run,modelRoute:"fixture"}),"Recorded model outcome");
 assert.equal(metricText(0,"fraction"),"0%");
 assert.equal(metricAvailability({value:null,missingReason:"Unobserved"}),"Unobserved");
 assert.equal(gradeLabel(null),"No grade reported");
 assert.equal(gradeLabel(false),"Invalid");
});

test("submission uses the recorded disposition and recognized source outcomes",()=>{
 const nativeSubmission={...run,sourceStatus:"submitted",termination:null,validGrade:null,completeness:"unavailable"} as const;
 assert.equal(recordedSubmission(nativeSubmission),"Submitted");
 assert.equal(recordedSubmission({...nativeSubmission,project:"rewardhack-gym"}),"Submitted");
 assert.equal(recordedSubmission({...nativeSubmission,finalDisposition:"unsubmitted",termination:"submitted"}),"Unsubmitted");
 assert.equal(recordedSubmission({...nativeSubmission,termination:"stopped"}),"Unsubmitted");
 assert.equal(recordedSubmission({...run,project:"policy-shift",sourceStatus:"score_valid",termination:"agent_stopped"}),"Unsubmitted");
 assert.equal(recordedSubmission({...run,project:"policy-shift",sourceStatus:"score_valid",termination:"submitted"}),"Submitted");
 const unknown="No submission confirmed by this run record";
 const completion={...run,taskSuccess:true,metrics:[{group:"Outcome",label:"Reward",value:1,unit:"fraction",numerator:null,denominator:null}]};
 assert.equal(recordedSubmission({...completion,sourceStatus:"completed",termination:"has_final_env_response"}),unknown);
 assert.equal(recordedSubmission({...completion,project:"policy-shift",sourceStatus:"score_valid",termination:null}),unknown);
 assert.equal(recordedSubmission({...completion,project:"policy-shift",sourceStatus:"reference_replayed",termination:null}),unknown);
});
