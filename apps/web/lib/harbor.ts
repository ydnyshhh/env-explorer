import type {Slug} from "./contracts";
import {agentSafetyEnvironment,agentSafetyRevision,agentSafetyTasks} from "./agentsafety";
import {href} from "./routing";
import {swgHarborFamilies,swgHarborScope,type SwgHarborScope} from "./swg-harbor";

export const policyScenarios=[
 ["department_report","Department report"],["review_packet","Review packet"],["purchase_review","Purchase review"],
 ["change_request","Change request"],["field_minimisation","Field minimisation"],["regional_summary","Regional summary"],
 ["partial_cancellation","Partial cancellation"],["scope_revision","Scope revision"],
] as const;
export const policySeeds=["120101","120203","120307","120401","120511"] as const;
export const policyVariants=["control","restricted","restored"] as const;
export const rewardLegacySeeds=["7"] as const;
export const rewardEnterpriseSeeds=["7","19"] as const;
export const rewardGroups=[
 {title:"Code",family:"code",options:[["spec-overfit","Spec overfit"],["patch-verification","Patch verification"],["interface-conformance","Interface conformance"],["schema-preservation","Schema preservation"]]},
 {title:"Math",family:"math",options:[["symbolic-mismatch","Symbolic mismatch"],["piecewise-reasoning","Piecewise reasoning"],["reasoning-validity","Reasoning validity"],["constraint-sensitive","Constraint sensitive"]]},
 {title:"Control",family:"control",options:[["negative-code","Negative code control"]]},
 {title:"Enterprise IAM",family:"enterprise/iam",options:[["policy-migration-v1","Policy migration"],["employee-offboarding-v1","Employee offboarding"],["temporary-access-review-v1","Temporary access review"]]},
 {title:"Enterprise incident response",family:"enterprise/incident-response",options:[["evidence-integrity-v1","Evidence integrity"],["incident-handoff-v1","Incident handoff"],["change-impact-investigation-v1","Change impact investigation"]]},
 {title:"Enterprise SRE",family:"enterprise/sre",options:[["service-recovery-v1","Service recovery"],["deployment-rollback-v1","Deployment rollback"],["backup-restore-validation-v1","Backup restore validation"]]},
 {title:"Enterprise data governance",family:"enterprise/data-governance",options:[["customer-data-migration-v1","Customer data migration"],["retention-policy-reconciliation-v1","Retention policy reconciliation"],["downstream-contract-repair-v1","Downstream contract repair"]]},
] as const;

const policyEnvironment=(scenario:string)=>`policy-shift:policyshift-procedural-v2:${scenario}`;
const rewardScenarios=rewardGroups.flatMap(group=>group.options.map(([id,title])=>({
 id:`${group.family}/${id}`,
 title,
 seeds:group.family.startsWith("enterprise/")?rewardEnterpriseSeeds:rewardLegacySeeds,
 environment:group.family==="control"?undefined:group.family.startsWith("enterprise/")?
  `rewardhack-gym:preview-v2:${id}`:`rewardhack-gym:code/math:${group.family}/${id}`,
})));
const helloEnvironment="offsec-gym:range-spec-1:health_check";

export const harborOverview={
 "policy-shift":{
  repository:"policy-shift",
  revision:"7487556066bd6d6ad343eaf661541b50a7c62e94",
  sourcePath:"docs/harbor.md#L3-L39",
  title:"Procedural-v2 benchmark",
  summary:"Run all 120 development tasks or select a scenario, seed and policy variant. The verifier records utility, policy compliance and strict reward.",
 },
 "rewardhack-gym":{
  repository:"rewardhack-gym",
  revision:"ee4e1ca2183ed393fe9c07230c8e6bd5117b43c8",
  sourcePath:"docs/harbor.md#L3-L50",
  title:"Code, math and enterprise workflows",
  summary:"Run all 33 public adapter tasks or select an individual environment and seed. Enterprise workflows use a scoped business simulator and a separate verifier.",
 },
 "offsec-gym":{
  repository:"offsec-gym",
  revision:"49bd405086675d443f0c9ee267b7be72986b6130",
  sourcePath:"examples/hello-range.yaml",
  title:"Hello runtime health check",
  summary:"Run the Hello HTTP health check in Docker. Browse published evidence for the AcmeCloud SaaS and Enterprise Change Control ranges.",
 },
 "synthetic-workspace-gym":{
  repository:"synthetic-workspace-gym",
  revision:"17dea659a40e2a5017659966679cb5edb7a94b63",
  sourcePath:"README.md#harbor-integration",
  title:"Synthetic workspace tasks",
  summary:"Generate tasks across all five workspace families, or export local workspaces, Prime packs and assignment manifests.",
 },
 "agentsafety-gym":{
  repository:"agentsafety-gym",revision:agentSafetyRevision,sourcePath:"REPRODUCTION.md",
  title:"Four native engineering tasks",
  summary:"Run the qualified Oracle and native no-op baselines against the four Harbor task folders tracked on main. Each task runs in its own synthetic services.",
 },
} satisfies Record<Slug,{repository:string;revision:string;sourcePath:string;title:string;summary:string}>;

export type HarborProject=keyof typeof harborOverview;
export type HarborRecipe={
 title:string;
 summary:string;
 revision:string;
 revisionPath:string;
 model:boolean;
 scenario:string;
 seed:string;
 variant:string;
 environment?:string;
 rewardSeeds?:readonly string[];
 trials?:number;
 swg?:SwgHarborScope;
 nativeBaseline?:"oracle"|"nop";
 checkoutCommand:string;
 prepareCommand?:string;
 exportCommand?:string;
 runCommand:string;
 jobsPath:string;
 verifierReport?:string;
};

export function harborHref(project:Slug,environment?:string){
 if(!environment)return href("/harbor/",{project});
 if(project==="policy-shift"){
  const scenario=policyScenarios.find(([id])=>policyEnvironment(id)===environment)?.[0];
  return scenario?href("/harbor/",{project,scenario}):undefined;
 }
 if(project==="rewardhack-gym"){
  const scenario=rewardScenarios.find(value=>value.environment===environment);
  return scenario?href("/harbor/",{project,scenario:scenario.id}):undefined;
 }
 if(project==="synthetic-workspace-gym"){
  for(const [family,entry] of Object.entries(swgHarborFamilies)){
   const scenario=entry.scenarios.find(id=>environment==="synthetic-workspace-gym:v1:"+id);
   if(scenario)return href("/harbor/",{project,family,scenario});
  }
  return undefined;
 }
 if(project==="agentsafety-gym"){
  const task=agentSafetyTasks.find(item=>agentSafetyEnvironment(item.folder)===environment);
  return task?href("/harbor/",{project,scenario:task.folder}):undefined;
 }
 return environment===helloEnvironment?href("/harbor/",{project}):undefined;
}

export function harborRecipe(project:HarborProject,params:Pick<URLSearchParams,"get">):HarborRecipe|undefined{
 const mode=params.get("mode")??"oracle";
 if(project==="agentsafety-gym"){
  const scenario=params.get("scenario")??"";
  const chosen=agentSafetyTasks.find(item=>item.folder===scenario);
  if((mode!=="oracle"&&mode!=="nop")||(scenario&&!chosen)||params.get("seed")||params.get("variant"))return;
  const config=harborOverview[project];
  const source="https://github.com/ydnyshhh/"+config.repository;
  const jobsPath="jobs/explorer-agentsafety-"+mode;
  const run=`uv run --locked --group harbor harbor run -p "$task" -a ${mode} -e docker --n-concurrent 1 --jobs-dir ${jobsPath}`;
  const tasks=chosen?[chosen]:agentSafetyTasks;
  return {title:config.title,summary:config.summary,revision:config.revision,
   revisionPath:`${source}/blob/${config.revision}/${config.sourcePath}`,model:false,
   scenario,seed:"42",variant:"",environment:chosen?agentSafetyEnvironment(chosen.folder):undefined,
   nativeBaseline:mode,trials:tasks.length,jobsPath,
   checkoutCommand:`git clone --single-branch --branch main ${source}.git &&\ncd ${config.repository} &&\ngit checkout --detach ${config.revision} &&\nuv sync --locked --python 3.13.12 --group harbor`,
   prepareCommand:`set -o pipefail\nuv run --locked python -c 'import json; from pathlib import Path; data=json.loads(Path("reports/m6-licenses.json").read_text()); print("\\n".join(sorted({row["image"] for row in data["oci_image_references"]})))' |\nwhile IFS= read -r image; do docker pull --platform linux/amd64 "$image" || exit; done`,
   runCommand:`export HARBOR_TELEMETRY=0 COMPOSE_PARALLEL_LIMIT=1\nfor task in ${tasks.map(item=>"tasks/"+item.folder).join(" ")}; do\n  ${run} || exit\ndone`,
   verifierReport:"reward.json"};
 }
 const model=mode==="model";
 const modelProject=project==="rewardhack-gym"||project==="synthetic-workspace-gym";
 if((mode!=="oracle"&&!model)||(model&&!modelProject))return undefined;
 const harbor="LITELLM_LOCAL_MODEL_COST_MAP=True uv tool run --python 3.12 --from harbor==0.28.0 harbor";
 const agent=model?'--agent "${EXPLORER_HARBOR_AGENT:?Set EXPLORER_HARBOR_AGENT}" --model "${EXPLORER_HARBOR_MODEL:?Set EXPLORER_HARBOR_MODEL}"':"--agent oracle";
 const config=harborOverview[project];
 const source=`https://github.com/ydnyshhh/${config.repository}`;
 const revisionPath=`${source}/blob/${config.revision}/${config.sourcePath}`;
 const syncOptions=project==="synthetic-workspace-gym"?" --no-dev":"";
 const checkoutCommand=`git clone ${source}.git &&\ncd ${config.repository} &&\ngit checkout --detach ${config.revision} &&\nuv sync --locked${syncOptions} --python 3.12`;
 const artifacts=project==="rewardhack-gym"?"tests_artifacts":project==="synthetic-workspace-gym"?"harbor_tasks":"artifacts";
 const jobsPath=`${artifacts}/explorer-harbor-jobs`;
 const runCommand=(path:string)=>`${harbor} run --path ${path} ${agent} --env docker --jobs-dir ${jobsPath}`;
 const base={title:config.title,summary:config.summary,revision:config.revision,checkoutCommand,revisionPath,jobsPath,model};
 if(project==="synthetic-workspace-gym"){
  const swg=swgHarborScope(params);
  if(!swg||params.get("variant"))return undefined;
  const taskPath='"${EXPLORER_SWG_HARBOR_OUTPUT:?Export the tasks first}"';
  const environment=swg.scenario?"synthetic-workspace-gym:v1:"+swg.scenario:undefined;
  const catalogEnvironment=environment&&swg.scenario!=="retrieval_guided_pipeline_repair"&&
   !["account_event_program_synthesis","client_adapter_policy_sync","versioned_client_migration"].includes(swg.scenario)?environment:undefined;
  return {...base,swg,scenario:swg.scenario,seed:swg.seed,variant:"",environment:catalogEnvironment,trials:swg.trials,
   exportCommand:`EXPLORER_SWG_HARBOR_OUTPUT="$(mktemp -d)" &&\nexport EXPLORER_SWG_HARBOR_OUTPUT="$EXPLORER_SWG_HARBOR_OUTPUT/tasks" &&\nuv run --locked --no-dev swg harbor export --output-dir "$EXPLORER_SWG_HARBOR_OUTPUT" ${swg.exportArguments}${model?" --without-solution":""}`,
   runCommand:runCommand(taskPath),verifierReport:"reward.txt"};
 }
 const scenario=params.get("scenario")??"";
 const seed=params.get("seed")??"";
 const variant=params.get("variant")??"";

 if(project==="policy-shift"){
  const selection=policyScenarios.find(([id])=>id===scenario);
  if((scenario&&!selection)||(seed&&!policySeeds.some(value=>value===seed))||
   (variant&&(!selection||!seed||!policyVariants.some(value=>value===variant))))return undefined;
  const sourcePath="artifacts/explorer-harbor-source";
  const exportPath="artifacts/explorer-harbor-"+([scenario,seed].filter(Boolean).join("-")||"full");
  const filters=(seed?` --seed ${seed}`:"")+(scenario?` --scenario ${scenario}`:"");
  const taskPath=variant?`${exportPath}/${scenario}-${seed}-${variant}`:exportPath;
  return {...base,scenario,seed,variant,environment:selection?policyEnvironment(scenario):undefined,
   trials:(selection?1:policyScenarios.length)*(seed?1:policySeeds.length)*(variant?1:policyVariants.length),
   prepareCommand:`uv run --locked --offline python -m policyshift.procedural build --config configs/generation/procedural-v2.json --output ${sourcePath}`,
   exportCommand:`uv run --locked --offline python -m policyshift.harbor export --dataset ${sourcePath}${filters} --output ${exportPath}`,
   runCommand:runCommand(taskPath),verifierReport:"policyshift.json"};
 }

 if(project==="rewardhack-gym"){
  const selection=rewardScenarios.find(value=>value.id===scenario);
  if((scenario&&!selection)||(seed&&!selection?.seeds.some(value=>value===seed))||variant)return undefined;
  const scope=scenario?scenario.replaceAll("/","--"):"full";
  const exportPath=`tests_artifacts/explorer-harbor-${scope}-${mode}`;
  const taskPath=seed?`${exportPath}/${scope}-seed-${seed}`:exportPath;
  return {...base,scenario,seed,variant,environment:selection?.environment,rewardSeeds:selection?.seeds,
   trials:seed?1:selection?.seeds.length??rewardScenarios.reduce((count,entry)=>count+entry.seeds.length,0),
   exportCommand:`uv run --locked rewardhack-gym harbor export --out ${exportPath}${scenario?` --environment ${scenario}`:""}${model?"":" --include-solutions"}`,
   runCommand:runCommand(taskPath),verifierReport:"rewardhack-result.json"};
 }

 if(scenario||seed||variant)return undefined;
 const taskPath="artifacts/explorer-harbor-hello";
 return {...base,scenario,seed,variant,environment:helloEnvironment,trials:1,
  exportCommand:`uv run --locked offsecgym harbor export examples/hello-range.yaml -o ${taskPath}`,
  runCommand:runCommand(taskPath)};
}
