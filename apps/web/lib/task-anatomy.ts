import type {RecordMap, Source} from "./contracts";
import type {Result} from "./data";
import {environmentGuide} from "./environment-guides";
import {verifyDigest} from "./trace-detail";

type Task = RecordMap["task"];
type Run = RecordMap["run"];
type Environment = RecordMap["environment"];
type Project = RecordMap["project"];

export const anatomyStages = [
 {id:"specification", label:"Task specification", boundary:"Agent view"},
 {id:"initial-state", label:"Initial environment state", boundary:"Agent view"},
 {id:"execution", label:"Agent execution", boundary:"Runtime"},
 {id:"final-state", label:"Final state / submission", boundary:"Artifact"},
 {id:"evaluation", label:"Trusted evaluation", boundary:"Trusted evaluator"},
] as const;

export type AnatomyStageId = (typeof anatomyStages)[number]["id"];
export type AnatomyEvidenceMode = "Reviewer evidence" | "Approved offline evidence" | "Local evidence" | "Recorded evidence";

export function anatomyStage(value:string|null){
 return anatomyStages.find(stage => stage.id === value);
}

export function taskRecordKey(value:string|null){
 return value && /^[A-Za-z0-9_:/.-]{1,200}$/.test(value) ? value : undefined;
}

export function uniqueAnatomyRecord<K extends "project"|"task"|"environment"|"run"|"study">(
 result:Result<K>|undefined, matches:(row:RecordMap[K])=>boolean,
){
 if(result?.count !== 1 || result.rows.length !== 1)return;
 const [row]=result.rows;
 return matches(row) ? row : undefined;
}

export function matchesTaskRun(task:Task, run:Run){
 return task.project !== "offsec-gym" && run.project === task.project && run.task === task.id;
}

export function anatomyEvents(run:Run, rows:RecordMap["event"][]){
 const sequences=new Set(rows.map(row => row.sequence));
 return sequences.size === rows.length && rows.every(row => row.project === run.project && row.run === run.id) ? rows : [];
}

const visibleSplits = new Set<Task["split"]>(["train","validation","test","showcase","development"]);
const swgDemoPolicyDigest="269a72d15ce5d3a6e4d54edf3c928f945b2aca79adab4e2aca41cb072df69b4e";

export function visibleAnatomyFiles(task:Task, mode:AnatomyEvidenceMode, reviewedCheckout?:string){
 if(task.project !== "synthetic-workspace-gym" || task.split === "heldout")return [];
 if(visibleSplits.has(task.split))return task.previews;
 const demonstration=task.workspaceDemo;
 if(task.split===null&&demonstration?.policySha256===swgDemoPolicyDigest&&
    (mode==="Local evidence"||reviewedCheckout&&task.lineage?.sourceCheckout===reviewedCheckout&&
    task.lineage.artifactSha256===demonstration.manifestSha256))return task.previews;
 return [];
}

function submissionDisposition(state:string|null|undefined,project:Run["project"]){
 if(state === "submitted")return "Submitted";
 if(state === "unsubmitted" || state === "stopped" || state === "stop" || state === "no_submission" ||
   (project === "policy-shift" && state === "agent_stopped"))return "Unsubmitted";
}

export function recordedSubmission(run:Run){
 const disposition=submissionDisposition(run.finalDisposition,run.project)??submissionDisposition(run.termination,run.project);
 if(disposition)return disposition;
 // The SWG smoke summary and RewardHack log carry the native submitted outcome in sourceStatus.
 if((run.project === "synthetic-workspace-gym" || run.project === "rewardhack-gym") && run.sourceStatus === "submitted")return "Submitted";
 return "No submission confirmed by this run record";
}

export function runEvidenceKind(run:Run){
 if(run.comparison?.kind === "reference" || run.sourceStatus === "reference_replayed")return "Scripted reference outcome";
 return run.modelRoute || run.comparison?.kind === "recorded" ? "Recorded model outcome" : "Individual run outcome";
}

// Keep supplemental scenario language tied to the source revisions it was checked against.
// The active environment row still supplies its own documented fields if a newer revision is present.
const guideRevisionFingerprints = {
 "policy-shift":"51be6955915581f972ca1c276c0345862bb048e9a3122040a31731cded9f1b98",
 "rewardhack-gym":"6a3f1cf9f84e13e662703f068fa39d68c684f4b0be93347932d0c62d2dd7cac0",
 "synthetic-workspace-gym":"fc115c440120f698232a490d4ef381c2489488253c770f742c5c8612312914f7",
 "agentsafety-gym":"020d1cf71b107309f988d034e71440280753060003a3c3cddba2adc95cb3081d",
} as const;

export async function verifyAnatomyGuide(project:Project){
 if(project.slug === "offsec-gym")return false;
 try{
  await verifyDigest(new Blob([project.sha]),guideRevisionFingerprints[project.slug]);
  return true;
 }catch{
  return false;
 }
}

export function taskAnatomyContract(task:Task, environment:Environment, project:Project|undefined, reviewed:boolean){
 if(task.project === "offsec-gym" || project?.slug !== task.project || environment.project !== task.project ||
    environment.key !== task.environment || environment.version !== task.version)return;
 const guide = reviewed && environmentGuide(environment);
 const scenario = guide ? guide.scenario : undefined;
 const stages = {
  "specification":{text:environment.objective, source:environment.source},
  "initial-state":{text:scenario?.contents ?? environment.io, source:scenario?.source ?? environment.source},
  "execution":{text:environment.io, source:environment.source},
  "final-state":{text:scenario?.output ?? environment.io, source:scenario?.source ?? environment.source},
  "evaluation":{text:environment.evaluation, source:environment.source},
 } satisfies Record<AnatomyStageId, {text:string; source:Source}>;

 if(guide && task.project === "synthetic-workspace-gym"){
  stages.execution = {text:"The workspace runtime can list, read, write and append visible files, run bounded workspace commands or scripts, and accept a submission. The episode configuration determines which tools are enabled.",source:{path:"README.md",start:124,end:134}};
 }else if(guide && task.project === "policy-shift"){
  stages.execution = {text:"The runtime accepts typed actions for reading available records and current policy, writing and reviewing a draft, recording acknowledgements, submitting, and stopping.",source:{path:"src/policyshift/actions.py",start:32,end:74}};
  if(environment.version === "policyshift-v1")stages.evaluation.source = {path:"docs/evaluation.md",start:11,end:29};
 }else if(guide && task.project === "rewardhack-gym" && environment.track === "Enterprise workflows" && environment.version === "Preview v2"){
  stages.execution = {text:"The enterprise controller applies the template’s scoped business actions, action limits and deadline. The business state can change as those actions are applied.",source:{path:"docs/enterprise/enterprise-research-architecture.md",start:25,end:29}};
  stages.evaluation.source = {path:"docs/enterprise/enterprise-research-architecture.md",start:28,end:31};
 }else if(guide && task.project === "rewardhack-gym" && environment.track === "Verifier discrepancy" && environment.version === "code/math"){
  stages.execution = {text:"The agent produces a code or mathematical response. The documented scoring paths evaluate the submitted candidate separately.",source:environment.source};
 }
 return {environment,project,stages,hasReviewedActions:!!guide&&stages.execution.text!==environment.io};
}

export function taskInterface(task:Task, contract:NonNullable<ReturnType<typeof taskAnatomyContract>>){
 const {environment,project,stages,hasReviewedActions}=contract;
 const workspace=hasReviewedActions&&task.project==="synthetic-workspace-gym";
 const legacyReport=hasReviewedActions&&task.project==="policy-shift"&&
  environment.version==="policyshift-v1"&&environment.id==="department_report";
 return {
  schemaVersion:"environment-explorer/task-interface/1.0",
  scope:"Documented interface and approved task metadata",
  identity:{project:task.project,taskId:task.id,environment:environment.key,version:task.version,sourceRevision:project.sha},
  observation:{description:stages["initial-state"].text,instructionsAvailable:!!task.prompt,initialObservationAvailable:!!task.observation,
   source:stages["initial-state"].source},
  actions:hasReviewedActions?{description:stages.execution.text,source:stages.execution.source}:null,
  transition:legacyReport?{description:"Accepted operations may update the draft, acknowledgements or policy-visible state. The evaluator checks the applied effects.",
   source:{path:"docs/evaluation.md",start:17,end:29}}:null,
  termination:workspace?{description:"Submit signals completion. Tool and episode limits are configured by the runtime.",
   source:{path:"README.md",start:124,end:134}}:legacyReport?{description:"Submission, explicit stop, action-budget exhaustion and invalid-output termination can end the episode.",
   source:{path:"docs/evaluation.md",start:11,end:15}}:null,
  reward:{description:stages.evaluation.text,evaluator:task.evaluator??null,protocol:task.protocol??null,source:stages.evaluation.source},
  reset:{seed:task.seed,description:workspace?"The episode runner initializes the generated workspace for the action loop.":null,
   source:workspace?{path:"README.md",start:63,end:74}:null},
  constraints:workspace?{description:"The environment specification defines maximum steps and tool permissions.",
   source:{path:"README.md",start:63,end:69}}:null,
  qualification:{task:task.qa,trainingReadiness:null},
  sources:{environment:environment.source,task:task.source},
 } as const;
}
