import assert from "node:assert/strict";
import test from "node:test";
import rawCatalog from "../lib/public-catalog.json";
import rawEvidence from "../lib/capability-evidence.json";
import {catalog,slugs} from "../lib/contracts";
import {
 capabilityDefinitions, filterCapabilityDefinitions, getCapabilityClaim, getScopedCapabilityClaims,
 getTechnicalCharacteristic, hasVerifiedDifference, parseCapabilityEvidence, technicalProperties, verifyCapabilityProject,
} from "../lib/capabilities";
import {sourceHref} from "../lib/routing";

const sourceCatalog=catalog.parse(rawCatalog);
const projects=await Promise.all(sourceCatalog.projects.map(verifyCapabilityProject));
const project=(slug:(typeof slugs)[number])=>projects.find(project=>project.slug===slug)!;

test("capability manifest has complete ordered project rows and attests only the catalog revision",()=>{
 const manifest=parseCapabilityEvidence(rawEvidence,sourceCatalog);
 assert.deepEqual(manifest.projects.map(project=>project.project),slugs);
 assert.deepEqual(capabilityDefinitions.map(row=>row.id),[
  "multi_turn_tool_use","stateful_execution","dynamic_constraints","long_horizon_tasks","procedural_generation",
  "reward_integrity","independent_verification","artifact_generation","counterfactual_branching",
 ]);
 assert.deepEqual(technicalProperties.map(row=>row.id),[
  "runtime","observation_space","action_space","reward_type","state_persistence","difficulty_control",
  "reproducibility","isolation_trust_boundary","framework_integrations",
 ]);
 assert.equal(new Set(capabilityDefinitions.map(row=>row.label)).size,capabilityDefinitions.length);
 assert.equal(new Set(technicalProperties.map(row=>row.label)).size,technicalProperties.length);
 assert.ok(projects.every(project=>project.revisionVerified));
 assert.ok(projects.every(project=>!JSON.stringify(rawEvidence).includes(project.sha)));
 const policy=project("policy-shift");
 const claim=getCapabilityClaim(policy,"dynamic_constraints");
 assert.equal(claim.status,"core");
 assert.ok(claim.sources.every(ref=>ref.revision===policy.sha&&sourceHref(policy.slug,ref.revision,ref).includes(policy.sha)));
});

test("invalid identity, path, status, line range, missing support, and catalog scope fail closed",()=>{
 const duplicate=structuredClone(rawEvidence);
 duplicate.projects[0].capabilities.push(duplicate.projects[0].capabilities[0]);
 assert.throws(()=>parseCapabilityEvidence(duplicate,sourceCatalog),/Duplicate/);
 const file=structuredClone(rawEvidence);
 const firstRef=Object.values(file.projects[0].references)[0]!;
 firstRef.path="docs/../outside.md";
 assert.throws(()=>parseCapabilityEvidence(file,sourceCatalog));
 firstRef.path="README.md";
 firstRef.start=0;
 assert.throws(()=>parseCapabilityEvidence(file,sourceCatalog));
 const status=structuredClone(rawEvidence);
 status.projects[0].capabilities[0].status="perfect";
 assert.throws(()=>parseCapabilityEvidence(status,sourceCatalog));
 status.projects[0].capabilities[0].status="core";
 status.projects[0].capabilities[0].sources=[];
 assert.throws(()=>parseCapabilityEvidence(status,sourceCatalog),/source references/);
 const scope=structuredClone(rawEvidence);
 Object.assign(scope.projects[0].scopes[1],{environmentKeys:["policy-shift:absent"]});
 assert.throws(()=>parseCapabilityEvidence(scope,sourceCatalog),/unknown environment/);
 Object.assign(scope.projects[0].scopes[1],{environmentKeys:["offsec-gym:range-spec-1:health_check"]});
 assert.throws(()=>parseCapabilityEvidence(scope,sourceCatalog),/Invalid versioned capability scope/);
});

test("stale revisions withhold source links and environment evidence requires an explicit exact match",async()=>{
 const reward=project("rewardhack-gym");
 const stale=await verifyCapabilityProject({...reward,sha:"f".repeat(40)});
 assert.equal(stale.revisionVerified,false);
 assert.equal(getCapabilityClaim(stale,"stateful_execution").status,"unverified");
 assert.deepEqual(getCapabilityClaim(stale,"stateful_execution").sources,[]);
 assert.match(getCapabilityClaim(stale,"stateful_execution").explanation,/revision/);
 assert.deepEqual(getScopedCapabilityClaims(stale,"stateful_execution"),[]);
 assert.equal(getTechnicalCharacteristic(stale,"runtime").availability,"unverified");

 const outputs=sourceCatalog.environments.find(environment=>environment.project===reward.slug&&environment.version==="code/math")!;
 const enterprise=sourceCatalog.environments.find(environment=>environment.project===reward.slug&&environment.version==="Preview v2")!;
 assert.equal(getCapabilityClaim(reward,"stateful_execution",outputs).status,"not_primary");
 assert.equal(getCapabilityClaim(reward,"stateful_execution",enterprise).status,"core");
 assert.equal(getCapabilityClaim(reward,"stateful_execution",{...enterprise,version:"Preview v3"}).status,"unverified");
 assert.equal(getCapabilityClaim(reward,"artifact_generation",enterprise).status,"unverified");
 assert.equal(getTechnicalCharacteristic(reward,"reward_type",enterprise).availability,"documented");
 assert.equal(getTechnicalCharacteristic(reward,"runtime",enterprise).availability,"unverified");
});

test("workspace verification and PolicyShift submission mechanics use exact family evidence",()=>{
 const workspace=project("synthetic-workspace-gym");
 const environments=sourceCatalog.environments.filter(environment=>environment.project===workspace.slug);
 const evaluatorPaths={tabular:"tabular.py",script_repair:"script_repair.py",pipeline:"pipeline.py",retrieval_workspace:"retrieval_workspace.py"};
 for(const environment of environments){
  const claim=getCapabilityClaim(workspace,"independent_verification",environment);
  assert.equal(claim.status,"core");
  assert.equal(claim.scope.family,environment.family);
  const evaluator=evaluatorPaths[environment.family as keyof typeof evaluatorPaths];
  assert.ok(evaluator&&claim.sources.some(ref=>ref.path.endsWith("/"+evaluator)));
  const reward=getTechnicalCharacteristic(workspace,"reward_type",environment);
  assert.equal(reward.availability,"documented");
  assert.equal(reward.scope.family,environment.family);
  assert.equal(getCapabilityClaim(workspace,"independent_verification",{...environment,version:"v2"}).status,"unverified");
  assert.equal(getTechnicalCharacteristic(workspace,"reward_type",{...environment,key:workspace.slug+":v1:unknown"}).availability,"unverified");
 }

 const policy=project("policy-shift");
 const approval=sourceCatalog.environments.find(environment=>environment.key==="policy-shift:policyshift-procedural-v2:purchase_review")!;
 const legacy=sourceCatalog.environments.find(environment=>environment.key==="policy-shift:policyshift-v1:purchase_review")!;
 const interruption=sourceCatalog.environments.find(environment=>environment.key==="policy-shift:policyshift-procedural-v2:scope_revision")!;
 assert.equal(getCapabilityClaim(policy,"long_horizon_tasks",approval).scope.family,"approval_workflows");
 assert.equal(getCapabilityClaim(policy,"long_horizon_tasks",legacy).status,"unverified");
 assert.equal(getCapabilityClaim(policy,"artifact_generation",interruption).scope.family,"task_interruption");
 assert.equal(getCapabilityClaim(policy,"artifact_generation",approval).status,"unverified");
 assert.match(getTechnicalCharacteristic(policy,"action_space",approval).summary,/approval sequence/);
 assert.match(getTechnicalCharacteristic(policy,"action_space",interruption).summary,/cancellation or replacement/);
 assert.equal(getCapabilityClaim(policy,"dynamic_constraints",interruption).scope.id,"procedural");
});

test("filters use only chosen projects and require two distinct verified statuses",()=>{
 const visible=[project("policy-shift"),project("offsec-gym")];
 assert.equal(hasVerifiedDifference(["core","unverified"]),false);
 assert.equal(hasVerifiedDifference(["unverified"]),false);
 assert.equal(hasVerifiedDifference(["partial","unverified","core"]),true);
 assert.equal(filterCapabilityDefinitions("  dYnAmIc  ","Agent interaction",visible,false)[0].id,"dynamic_constraints");
 assert.equal(filterCapabilityDefinitions("dynamic","",visible,true).length,0);
 assert.deepEqual(filterCapabilityDefinitions("stateful","",visible,true).map(row=>row.id),["stateful_execution"]);
 assert.equal(filterCapabilityDefinitions("","Agent interaction",[visible[0]],true).length,0);
 assert.equal(filterCapabilityDefinitions("","",[],true).length,0);
 assert.equal(filterCapabilityDefinitions("no match","",visible,false).length,0);
});
