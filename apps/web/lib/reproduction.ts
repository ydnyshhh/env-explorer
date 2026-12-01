import {z} from "zod";
import rawGuides from "./reproduction-guides.json";
import rawVerifications from "./reproduction-verifications.json";
import {slugSchema,slugs,source,type Catalog,type RecordMap,type Slug} from "./contracts";
import {repo} from "./routing";
import {verifyDigest} from "./trace-detail";

const identifier=z.string().max(70).regex(/^[a-z][a-z0-9-]*$/);
const title=z.string().min(2).max(140).refine(value=>value.trim()===value);
const description=z.string().min(12).max(420).refine(value=>value.trim()===value);
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const referenceKey=z.string().max(56).regex(/^[a-z][a-zA-Z0-9]*$/);
const reference=z.strictObject({
 path:source.shape.path.max(180).refine(path=>path.split("/").every(part=>part.length>0&&part!=="."&&part!==".."&&part.trim()===part)),
 start:z.number().int().positive().max(100_000),
 end:z.number().int().positive().max(100_000),
}).refine(value=>value.end>=value.start&&value.end-value.start<90);
export const guideEnvironmentKey=z.string().min(1).max(200).regex(/^[A-Za-z0-9_:/.-]+$/);
const scope=z.strictObject({environmentKey:guideEnvironmentKey.optional(),version:title.optional(),track:title.optional()});
const sources=z.array(referenceKey).min(1).max(5);
const stepFields={id:identifier,title,expected:description,sources};
const step=z.discriminatedUnion("kind",[
 z.strictObject({...stepFields,kind:z.literal("clone")}),
 z.strictObject({...stepFields,kind:z.literal("checkout")}),
 z.strictObject({...stepFields,kind:z.literal("command"),
  command:z.string().min(8).max(320),
 }),
 z.strictObject({...stepFields,kind:z.literal("read")}),
]);
const guide=z.strictObject({
 id:identifier,title,scope,purpose:description,
 availability:z.enum(["documented_demo","inspection_only","restricted"]),
 prerequisites:z.array(description).max(6),
 shell:z.literal("portable").optional(),
 installNetwork:z.enum(["may_require","not_used"]),
 sideEffects:description,
 requiresModelProvider:z.literal(false),
 requiresPaidService:z.literal(false),
 steps:z.array(step).min(1).max(8),
 limitations:z.array(description).min(1).max(6),
});
const projectGuides=z.strictObject({
 project:slugSchema,revisionSha256:digest,
 references:z.record(referenceKey,reference),
 guides:z.array(guide).min(1).max(10),
});
const manifest=z.strictObject({schemaVersion:z.literal("1.0"),projects:z.array(projectGuides).length(slugs.length)});
const swgOutcome=z.strictObject({
 environmentId:z.string().regex(/^[a-z_]+-d[1-5]-s\d{1,4}-[a-f0-9]{8}$/),
 episodeId:z.string().regex(/^[a-z_]+-d[1-5]-s\d{1,4}-[a-f0-9]{8}-heuristic-\d{13}$/),
 manifestSha256:digest,submitted:z.literal(true),actions:z.number().int().positive(),
 referenceScore:z.number().min(0).max(1),standaloneScore:z.number().min(0).max(1),
});
const verification=z.strictObject({
 project:slugSchema,guideId:identifier,revisionSha256:digest,observedAt:z.iso.datetime(),
 platform:title,pythonVersion:title,uvVersion:title,setup:description,observed:description,
 commands:z.array(z.strictObject({stepId:identifier,command:z.string().max(320),exitCode:z.literal(0)})).min(1).max(6),
 swgOutcome:swgOutcome.optional(),
});
const verificationManifest=z.strictObject({schemaVersion:z.literal("1.0"),receipts:z.array(verification).max(8)});

export type ReproductionGuide=z.infer<typeof guide>;
export type ReproductionStep=z.infer<typeof step>;
export type ReproductionProject=z.infer<typeof projectGuides>;
export type ReproductionReference=z.infer<typeof reference>;
export type ReproductionVerification=z.infer<typeof verification>;
type Environment=Pick<RecordMap["environment"],"project"|"key"|"version"|"track">;
type ActiveProject=Pick<RecordMap["project"],"slug"|"sha">;

const policyCommands=new Set([
 "uv sync --locked",
 "uv run --locked --offline policyshift scenarios list",
 "uv run --locked --offline policyshift run reference --output artifacts/quickstart-reference",
 "uv run --locked --offline policyshift run evaluate --run artifacts/quickstart-reference --output artifacts/quickstart-scores",
]);

const swgDemoPaths:Record<string,{family:string;scenario:string;instance:string;difficulty:number}>={
 tabular:{family:"tabular",scenario:"monthly_segment_report",instance:"tabular-d3-s42-abaefd45",difficulty:3},
 "script-repair":{family:"script_repair",scenario:"csv_schema_drift",instance:"script_repair-d3-s42-fc5a3a22",difficulty:3},
 pipeline:{family:"pipeline",scenario:"team_hours_pipeline",instance:"pipeline-d3-s42-1f709c2f",difficulty:3},
 retrieval:{family:"retrieval_workspace",scenario:"service_config_reconciliation",instance:"retrieval_workspace-d4-s42-571fba10",difficulty:4},
};

const swgCommandSteps=["generate-workspace","run-reference","evaluate-submission"] as const;

function reviewedCommand(project:Slug,entry:ReproductionGuide,stepId:string,command:string){
 if(project==="policy-shift")return entry.id==="department-report-reference"&&policyCommands.has(command);
 if(project!=="synthetic-workspace-gym")return false;
 if(stepId==="install-dependencies")return command==="uv sync --locked --no-dev";
 const demo=Object.hasOwn(swgDemoPaths,entry.id)?swgDemoPaths[entry.id]:undefined;
 if(!demo||entry.scope.environmentKey!==project+":v1:"+demo.scenario)return false;
 const generated=`{workspace-root}/verified-generated/reviewer-${entry.id}`;
 const episodes=`{workspace-root}/verified-episodes/reviewer-${entry.id}`;
 const environment=`${generated}/${demo.instance}`;
 const swg="uv run --locked --offline --no-dev swg";
 if(stepId==="generate-workspace")return command===`${swg} generate --family ${demo.family} --scenario ${demo.scenario} --count 1 --difficulty ${demo.difficulty} --seed 42 --output-dir "${generated}"`;
 if(stepId==="run-reference")return command===`${swg} run --environment "${environment}" --agent heuristic --output-dir "${episodes}"`;
 return stepId==="evaluate-submission"&&command===`${swg} evaluate --environment "${environment}" --workspace "${episodes}/{episode-id}/final_workspace"`;
}

export function guideMatchesEnvironment(entry:ReproductionGuide,environment:Environment,project:Slug){
 const {environmentKey,version,track}=entry.scope;
 return environment.project===project&&
  (!environmentKey||environmentKey===environment.key)&&(!version||version===environment.version)&&(!track||track===environment.track);
}

export function parseReproductionGuides(input:unknown,catalog?:Pick<Catalog,"projects"|"environments">){
 const parsed=manifest.parse(input);
 if(parsed.projects.some((item,index)=>item.project!==slugs[index]))throw new Error("Invalid reproduction project identity or order.");
 for(const item of parsed.projects){
  const {project,references,guides}=item;
  if(Object.keys(references).length>36)throw new Error("Too many reproduction sources.");
  if(catalog&&catalog.projects.filter(row=>row.slug===project).length!==1)throw new Error("Unknown reproduction project.");
  const guideIds=new Set<string>(),usedReferences=new Set<string>();
  for(const entry of guides){
   if(guideIds.has(entry.id)||new Set(entry.steps.map(row=>row.id)).size!==entry.steps.length)throw new Error("Duplicate reproduction guide or step ID.");
   guideIds.add(entry.id);
   if((entry.scope.environmentKey&&!entry.scope.environmentKey.startsWith(project+":"))||
      ((entry.scope.environmentKey||entry.scope.track)&&!entry.scope.version)||
      (catalog&&Object.keys(entry.scope).length>0&&!catalog.environments.some(row=>guideMatchesEnvironment(entry,row,project)))){
    throw new Error("Unknown reproduction environment or version.");
   }
   const demo=entry.availability==="documented_demo";
   if(demo&&(project==="offsec-gym"||project==="rewardhack-gym"||entry.steps[0]?.kind!=="clone"||
      entry.steps[1]?.kind!=="checkout"||!entry.steps.some(row=>row.kind==="command")||entry.installNetwork!=="may_require"||!entry.shell)){
    throw new Error("Invalid local demonstration.");
   }
   if((!demo&&(entry.installNetwork!=="not_used"||entry.shell))||entry.steps.some((row,index)=>
    (!demo&&row.kind!=="read")||(row.kind==="clone"&&index!==0)||(row.kind==="checkout"&&index!==1))){
    throw new Error("Inspection guides cannot offer executable steps.");
   }
   for(const itemStep of entry.steps){
    if(itemStep.kind==="command"&&!reviewedCommand(project,entry,itemStep.id,itemStep.command))throw new Error("Unreviewed reproduction command.");
    if(new Set(itemStep.sources).size!==itemStep.sources.length||itemStep.sources.some(key=>!Object.hasOwn(references,key))){
     throw new Error("Invalid reproduction step citation.");
    }
    for(const key of itemStep.sources)usedReferences.add(key);
   }
  }
  if(usedReferences.size!==Object.keys(references).length)throw new Error("Unused reproduction sources.");
 }
 return parsed;
}

export const reproductionGuides=parseReproductionGuides(rawGuides);
const byProject=new Map(reproductionGuides.projects.map(item=>[item.project,item]));

export function parseReproductionVerifications(input:unknown,audited=reproductionGuides){
 const parsed=verificationManifest.parse(input),identities=new Set<string>();
 for(const receipt of parsed.receipts){
  const identity=receipt.project+"/"+receipt.guideId;
  const project=audited.projects.find(item=>item.project===receipt.project);
  const entry=project?.guides.find(item=>item.id===receipt.guideId&&item.availability==="documented_demo");
  const outcome=receipt.swgOutcome;
  if(identities.has(identity)||!entry||project?.revisionSha256!==receipt.revisionSha256||
   new Set(receipt.commands.map(command=>command.stepId)).size!==receipt.commands.length||
   receipt.commands.some(command=>!entry.steps.some(item=>item.kind==="command"&&item.id===command.stepId&&item.command===command.command))){
   throw new Error("Reproduction receipt does not match the audited command and revision.");
  }
  if(outcome&&(receipt.project!=="synthetic-workspace-gym"||
     outcome.environmentId!==swgDemoPaths[entry.id]?.instance||!outcome.episodeId.startsWith(outcome.environmentId+"-heuristic-")||
     outcome.referenceScore!==outcome.standaloneScore||
     swgCommandSteps.some((stepId,index)=>receipt.commands[index]?.stepId!==stepId))){
   throw new Error("SWG evaluation receipt does not match the demonstrated workflow.");
  }
  identities.add(identity);
 }
 return parsed;
}

const observed=parseReproductionVerifications(rawVerifications);
export function reproductionVerification(project:ReproductionProject,entry:ReproductionGuide){
 return observed.receipts.find(receipt=>receipt.project===project.project&&receipt.guideId===entry.id&&receipt.revisionSha256===project.revisionSha256);
}

export async function activeReproductionGuides(active:ActiveProject,audited=byProject.get(active.slug)){
 if(!audited||active.slug!==audited.project||!/^[a-f0-9]{40}$/.test(active.sha))return;
 try{
  await verifyDigest(new Blob([active.sha]),audited.revisionSha256);
  return audited;
 }catch{
  // Stale or uncheckable pins stay unavailable.
 }
}

export function reproductionCommand(project:ActiveProject,step:ReproductionStep){
 if(step.kind==="clone")return "git clone "+repo(project.slug)+" reviewer-"+project.slug;
 if(step.kind==="checkout"&&/^[a-f0-9]{40}$/.test(project.sha))return "git switch --detach "+project.sha;
 if(step.kind==="command")return step.command;
}
