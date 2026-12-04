import type {Slug} from "./contracts";
import {href} from "./routing";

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
} satisfies Partial<Record<Slug,{repository:string;revision:string;sourcePath:string;title:string;summary:string}>>;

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
 trials:number;
 checkoutCommand:string;
 prepareCommand?:string;
 exportCommand:string;
 runCommand:string;
 jobsPath:string;
 verifierReport?:string;
};

export function isHarborProject(project:Slug):project is HarborProject{
 return Object.hasOwn(harborOverview,project);
}

export function harborHref(project:Slug,environment?:string){
 if(!isHarborProject(project))return undefined;
 if(!environment)return href("/harbor/",{project});
 if(project==="policy-shift"){
  const scenario=policyScenarios.find(([id])=>policyEnvironment(id)===environment)?.[0];
  return scenario?href("/harbor/",{project,scenario}):undefined;
 }
 if(project==="rewardhack-gym"){
  const scenario=rewardScenarios.find(value=>value.environment===environment);
  return scenario?href("/harbor/",{project,scenario:scenario.id}):undefined;
 }
 return environment===helloEnvironment?href("/harbor/",{project}):undefined;
}

export function harborRecipe(project:HarborProject,params:Pick<URLSearchParams,"get">):HarborRecipe|undefined{
 const config=harborOverview[project];
 const source=`https://github.com/ydnyshhh/${config.repository}`;
 const revisionPath=`${source}/blob/${config.revision}/${config.sourcePath}`;
 const checkoutCommand=`git clone ${source}.git &&\ncd ${config.repository} &&\ngit checkout --detach ${config.revision} &&\nuv sync --locked --python 3.12`;
 const scenario=params.get("scenario")??"";
 const seed=params.get("seed")??"";
 const variant=params.get("variant")??"";
 const mode=params.get("mode")??"oracle";
 const model=mode==="model";
 if((mode!=="oracle"&&!model)||(model&&project!=="rewardhack-gym"))return undefined;
 const harbor="LITELLM_LOCAL_MODEL_COST_MAP=True uv tool run --python 3.12 --from harbor==0.28.0 harbor";
 const agent=model?'--agent "${EXPLORER_HARBOR_AGENT:?Set EXPLORER_HARBOR_AGENT}" --model "${EXPLORER_HARBOR_MODEL:?Set EXPLORER_HARBOR_MODEL}"':"--agent oracle";
 const artifacts=project==="rewardhack-gym"?"tests_artifacts":"artifacts";
 const jobsPath=`${artifacts}/explorer-harbor-jobs`;
 const runCommand=(path:string)=>`${harbor} run --path ${path} ${agent} --env docker --jobs-dir ${jobsPath}`;
 const base={title:config.title,summary:config.summary,revision:config.revision,checkoutCommand,revisionPath,jobsPath,model};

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
