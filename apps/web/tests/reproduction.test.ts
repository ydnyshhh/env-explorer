import assert from "node:assert/strict";
import test from "node:test";
import rawCatalog from "../lib/public-catalog.json";
import rawGuides from "../lib/reproduction-guides.json";
import rawReceipts from "../lib/reproduction-verifications.json";
import {catalog} from "../lib/contracts";
import {
 activeReproductionGuides,guideMatchesEnvironment,parseReproductionGuides,
 parseReproductionVerifications,reproductionCommand,reproductionVerification,
} from "../lib/reproduction";

const publicCatalog=catalog.parse(rawCatalog);
const guides=parseReproductionGuides(rawGuides,publicCatalog);

test("each reproduction guide is attested to the active catalog revision",async()=>{
 for(const project of publicCatalog.projects){
  const audited=await activeReproductionGuides(project);
  assert.equal(audited?.project,project.slug);
  assert.equal(await activeReproductionGuides({...project,sha:"0".repeat(40)}),undefined);
 }
 assert.equal(guides.projects.flatMap(project=>project.guides).length,10);
});

test("exact environment keys and versions govern scoped guides",()=>{
 const swg=guides.projects[2],tabular=swg.guides[0];
 const monthly=publicCatalog.environments.find(env=>env.key===tabular.scope.environmentKey)!;
 assert.ok(guideMatchesEnvironment(tabular,monthly,swg.project));
 assert.equal(guideMatchesEnvironment(tabular,{...monthly,version:"future"},swg.project),false);
 assert.equal(guideMatchesEnvironment(tabular,{...monthly,key:"missing"},swg.project),false);
 const invalid=structuredClone(guides);
 invalid.projects[2].guides[0].scope.version="future";
 assert.throws(()=>parseReproductionGuides(invalid,publicCatalog),/environment or version/);
});

test("inspection-only guides cannot contain executable steps",()=>{
 const offsec=guides.projects[3],offsecProject=publicCatalog.projects.find(row=>row.slug===offsec.project)!;
 assert.ok(offsec.guides.flatMap(entry=>entry.steps).every(step=>reproductionCommand(offsecProject,step)===undefined));
 const invalid=structuredClone(rawGuides);
 invalid.projects[3].guides[0].steps[0]={...invalid.projects[3].guides[0].steps[0],kind:"command",command:"uv run unsupported-command"};
 assert.throws(()=>parseReproductionGuides(invalid,publicCatalog),/Inspection guides/);
});

test("observed verification is bound to the exact step and pin",()=>{
 const swg=guides.projects[2],tabular=swg.guides[0];
 const receipt=reproductionVerification(swg,tabular);
 assert.equal(receipt?.commands[0].exitCode,0);
 for(const guide of swg.guides){
  const verified=reproductionVerification(swg,guide);
  assert.deepEqual(verified?.commands.map(step=>step.stepId),["generate-workspace","run-reference","evaluate-submission"]);
  assert.equal(verified?.swgOutcome?.submitted,true);
  assert.equal(verified?.swgOutcome?.standaloneScore,1);
 }
 assert.equal(reproductionVerification(guides.projects[0],guides.projects[0].guides[0]),undefined);
 const tampered=structuredClone(rawReceipts);
 tampered.receipts[0].commands[0].command+=" --skip-validate";
 assert.throws(()=>parseReproductionVerifications(tampered,guides),/does not match/);
 const unmatched=structuredClone(rawReceipts);
 unmatched.receipts[0].swgOutcome.standaloneScore=0.5;
 assert.throws(()=>parseReproductionVerifications(unmatched,guides),/demonstrated workflow/);
});
