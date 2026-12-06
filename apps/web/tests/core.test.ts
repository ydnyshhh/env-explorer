import assert from "node:assert/strict";
import test from "node:test";
import data from "../lib/public-catalog.json";
import {catalog,graph,metric,slugs} from "../lib/contracts";
import {LocalDataSource} from "../lib/data";
import {environmentGraph,environmentGuide,workspaceFamilyGuide} from "../lib/environment-guides";
import {harborHref,harborRecipe,policyScenarios,policySeeds,policyVariants,rewardGroups} from "../lib/harbor";
import {href,matchesTriplet,metricText,pageNumber,safeNext,sourceHref} from "../lib/routing";

test("checked-in public evidence validates and has every supported project",()=>{
 const parsed=catalog.parse(data);
 assert.deepEqual(parsed.projects.map(project=>project.slug),slugs);
 assert.equal(parsed.environments.length,60);
 assert.equal(parsed.studies.length,15);
 assert.equal(parsed.datasets.length,7);
 assert.equal(parsed.graphs.length,8);
 assert.equal(new Set(parsed.environments.map(row=>row.key)).size,parsed.environments.length);
});

test("Harbor scopes cover the pinned development sets and reject unsupported commands",()=>{
 const params=(query="")=>new URLSearchParams(query);
 assert.equal(harborRecipe("policy-shift",params())?.trials,120);
 for(const [scenario] of policyScenarios)for(const seed of policySeeds)for(const variant of policyVariants){
  const recipe=harborRecipe("policy-shift",params(`scenario=${scenario}&seed=${seed}&variant=${variant}`));
  assert.ok(recipe);
  assert.equal(recipe.trials,1);
  assert.ok(recipe.runCommand.includes(`/${scenario}-${seed}-${variant} --agent oracle`));
 }
 assert.equal(harborHref("policy-shift","policy-shift:policyshift-v1:purchase_review"),undefined);
 assert.equal(harborRecipe("rewardhack-gym",params())?.trials,33);
 for(const {family,options} of rewardGroups)for(const [id] of options){
  const environment=`${family}/${id}`;
  const path=environment.replaceAll("/","--");
  const recipe=harborRecipe("rewardhack-gym",params(`scenario=${environment}&seed=7`));
  assert.ok(recipe);
  assert.equal(recipe.trials,1);
  assert.ok(recipe.runCommand.includes(`/${path}-seed-7 --agent oracle`));
  assert.ok(recipe.exportCommand?.includes(`--environment ${environment} --include-solutions`));
  assert.equal(harborRecipe("rewardhack-gym",params(`scenario=${environment}&seed=19`))?.trials,family.startsWith("enterprise/")?1:undefined);
 }
 const model=harborRecipe("rewardhack-gym",params("mode=model"));
 assert.ok(model);
 assert.ok(model.runCommand.includes("EXPLORER_HARBOR_AGENT"));
 assert.ok(model.exportCommand&&!model.exportCommand.includes("--include-solutions"));
 assert.equal(harborRecipe("rewardhack-gym",params("scenario=math/symbolic-mismatch%3Bother")),undefined);
 assert.equal(harborRecipe("policy-shift",params("variant=control")),undefined);
 assert.equal(harborRecipe("offsec-gym",params())?.trials,1);
 assert.equal(harborRecipe("offsec-gym",params("scenario=tenant_boundary_v1")),undefined);
 assert.equal(harborHref("offsec-gym","offsec-gym:range-spec-1:tenant_boundary_v1"),undefined);
});

test("SWG Harbor commands pin the adapter and respect scenario, level and source constraints",()=>{
 const swg=(query="")=>harborRecipe("synthetic-workspace-gym",new URLSearchParams(query));
 assert.match(swg()?.checkoutCommand??"",/git clone https:\/\/github\.com\/ydnyshhh\/synthetic-workspace-gym\.git.*\ncd synthetic-workspace-gym .*\ngit checkout --detach [a-f\d]{40}/);
 assert.equal(harborHref("synthetic-workspace-gym"),"/harbor/?project=synthetic-workspace-gym");
 assert.equal(swg()?.trials,25);
 const composite=swg("family=composite_workspace&scenario=retrieval_guided_pipeline_repair&difficulty=2&seed=42,43&mode=model");
 assert.equal(composite?.trials,2);
 assert.match(composite?.exportCommand??"",/--families composite_workspace --scenario retrieval_guided_pipeline_repair --difficulties 2 --seeds 42,43 --without-solution$/);
 assert.match(composite?.runCommand??"",/EXPLORER_SWG_HARBOR_OUTPUT/);
 assert.equal(swg("family=tabular&scenario=account_event_program_synthesis")?.trials,1);
 assert.equal(swg("family=tabular&scenario=account_event_program_synthesis&difficulty=2"),undefined);
 assert.equal(swg("family=tabular&scenario=path_batch"),undefined);
 assert.equal(swg("seed=42%3Babc"),undefined);
 assert.equal(swg("seed=42,042"),undefined);
 assert.equal(swg("source=existing")?.trials,undefined);
 assert.match(swg("source=existing")?.exportCommand??"",/--existing-environments .*EXPLORER_SWG_SOURCE/);
 assert.match(swg("source=split")?.exportCommand??"",/--split-manifest .*EXPLORER_SWG_SOURCE/);
 assert.match(swg("source=frozen")?.exportCommand??"",/--frozen-manifest .*EXPLORER_SWG_SOURCE/);
 assert.equal(harborHref("synthetic-workspace-gym","synthetic-workspace-gym:v1:sales_csv_pipeline"),
  "/harbor/?project=synthetic-workspace-gym&family=pipeline&scenario=sales_csv_pipeline");
});
test("every documented environment resolves to its own cited architecture",()=>{
 for(const row of catalog.parse(data).environments){
  const guide=environmentGuide(row);
  assert.ok(guide,row.key);
  const diagram=graph.parse(environmentGraph(row,guide));
  assert.equal(diagram.id,row.key);
  assert.ok(diagram.edges.length>=diagram.nodes.length-1,row.key);
  for(const stage of guide.stages){assert.ok(stage.input&&stage.output&&stage.check&&stage.source.path);}
 }
 assert.ok(workspaceFamilyGuide("pipeline")?.stages.some(stage=>stage.label==="Pipeline verifier"));
 assert.ok(workspaceFamilyGuide("script_repair")?.stages.some(stage=>stage.label==="Script test runner"));
});
test("policy treatments and security ranges expose their implemented data dependencies",()=>{
 const rows=catalog.parse(data).environments;
 const policy=rows.filter(row=>row.project==="policy-shift");
 const diagrams=policy.map(row=>environmentGraph(row,environmentGuide(row)!));
 assert.equal(new Set(diagrams.map(g=>g.nodes.map(n=>n.label).join("|"))).size,16);
 const legacy=diagrams.find(g=>g.id==="policy-shift:policyshift-v1:scope_revision")!;
 const generated=diagrams.find(g=>g.id==="policy-shift:policyshift-procedural-v2:scope_revision")!;
 assert.ok(legacy.nodes.some(n=>n.label==="Restore annex and checklist"));
 assert.ok(generated.nodes.some(n=>n.label==="Reuse replacement ID"));
 const security=rows.filter(row=>row.project==="offsec-gym").map(row=>environmentGraph(row,environmentGuide(row)!));
 assert.deepEqual(security.map(g=>g.nodes.length).sort(),[4,6,7]);
 assert.ok(security.some(g=>g.edges.some(e=>e.label==="Job queue")));
 assert.ok(security.some(g=>g.edges.some(e=>e.label==="Reference")));
});
test("redirects stay on declared internal routes",()=>{
 for(const bad of ["//example.org","/\\example.org","https://x","/%2f%2fx","/foo","/task/\n","/task/?q=a\\b"])assert.equal(safeNext(bad),"/share/review/");
 assert.equal(safeNext("/share/review/?tab=projects"),"/share/review/?tab=projects");
 assert.equal(safeNext("/samples/?q=world"),"/samples/?q=world");
 assert.equal(safeNext("/capabilities/?project=policy-shift&capability=dynamic_constraints"),"/capabilities/?project=policy-shift&capability=dynamic_constraints");
 for(const path of ["/quality/?project=policy-shift","/reviewer-kits/?project=synthetic-workspace-gym&dataset=fixture-1","/reproduce/?project=policy-shift","/harbor/?project=policy-shift","/case-studies/?project=policy-shift"]){
  assert.equal(safeNext(path),path);
 }
 assert.equal(safeNext("/task/?project=synthetic-workspace-gym&id=fixture-001&anatomy=evaluation"),"/task/?project=synthetic-workspace-gym&id=fixture-001&anatomy=evaluation");
 assert.equal(href("/task/",{id:"a/&",bad:null}),"/task/?id=a%2F%26");
 assert.equal(pageNumber("0"),1);
 assert.equal(pageNumber("18"),18);
});
test("missing denominator and source citation remain explicit",()=>{
 assert.equal(metricText(null,"fraction"),"Not reported");
 assert.equal(metricText(.76,"fraction"),"76%");
 assert.equal(metric.safeParse({label:"x",group:"x",value:0,unit:"fraction",numerator:0,denominator:0}).success,false);
 assert.match(sourceHref("policy-shift","a".repeat(40),{path:"docs/file name.md",start:2,end:4}),/file%20name.md#L2-L4$/);
});
test("graph rejects dangling nodes",()=>{
 const g=data.graphs[0];
 assert.equal(graph.safeParse({...g,edges:[{from:"missing",to:g.nodes[0].id,label:"bad"}]}).success,false);
});
test("only exact matched PolicyShift triplets are compatible",()=>{
 const rows=["control","restricted","restored"].map(variant=>({variant,project:"policy-shift",version:"v2",environment:"x",seed:1,group:"a",evaluator:"x",protocol:"y"}));
 assert.equal(matchesTriplet(rows),true);
 assert.equal(matchesTriplet([...rows.slice(0,2),{...rows[2],seed:2}]),false);
 assert.equal(matchesTriplet([...rows.slice(0,2),rows[1]]),false);
});
test("offline source only includes documented projections and paginates deterministically",async()=>{
 const source=LocalDataSource.fromCatalog(data);
 const a=await source.list("environment",{project:"policy-shift",size:3,page:1});
 const b=await source.list("environment",{project:"policy-shift",size:3,page:2});
 assert.equal(a.count,16);
 assert.equal(b.count,16);
 assert.equal(a.rows.some(x=>b.rows.some(y=>x.key===y.key)),false);
 assert.equal((await source.list("task")).count,0);
 assert.equal((await source.list("run")).count,0);
 assert.throws(()=>LocalDataSource.fromFile({schemaVersion:"1.0",collection:"arim-labs",records:[{kind:"task",body:{secret:"test"}}]},source));
 const reordered=Object.fromEntries(Object.entries(data.projects[0]).reverse());
 const restored=LocalDataSource.fromFile({schemaVersion:"1.0",collection:"arim-labs",records:[{kind:"project",body:reordered}]},source);
 assert.equal((await restored.list("project")).count,slugs.length);
});
