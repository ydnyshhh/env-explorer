import {devices,expect,test} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("index, five project routes and direct environment refresh",async({page},testInfo)=>{
 await page.goto("/");
 await expect(page.getByRole("heading",{name:"Environment Explorer"})).toBeVisible();
 const items=["PolicyShift","RewardHack-Gym","Synthetic Workspace Gym","OffSecGym","AgentSafety-Gym"];
 for(const title of items) await expect(page.getByRole("link",{name:"Open "+title,exact:true})).toBeVisible();
 await expect(page.getByLabel("Collection summary")).toContainText("60");
 await page.screenshot({path:testInfo.outputPath("research-index-desktop.png"),fullPage:true});
 await page.getByRole("link",{name:"Open PolicyShift"}).click();
 await expect(page.getByRole("heading",{name:"PolicyShift",exact:true})).toBeVisible();
 await page.getByRole("link",{name:"Environments",exact:true}).click();
 const environment=page.getByRole("link",{name:/Department report/}).first();
 await environment.click();
 await expect(page.getByRole("heading",{name:"Department report"})).toBeVisible();
 await page.reload();
 await expect(page.getByRole("heading",{name:"Environment definition"})).toBeVisible();
 await page.goBack();
 await expect(page.getByRole("heading",{name:"Environment registry"})).toBeVisible();
 await page.goForward();
 await expect(page.getByRole("heading",{name:"Department report"})).toBeVisible();
 for(const [path,title] of [["rewardhack-gym","RewardHack-Gym"],["synthetic-workspace-gym","Synthetic Workspace Gym"],["offsec-gym","OffSecGym"],["agentsafety-gym","AgentSafety-Gym"]]){
  await page.goto("/projects/"+path+"/");
  await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();
 }
});

test("project and environment introductions explain the task and evaluation",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const projects=[
  ["policy-shift","PolicyShift","permissions change","Purchase review"],
  ["rewardhack-gym","RewardHack-Gym","high score reflects","Symbolic mismatch"],
  ["synthetic-workspace-gym","Synthetic Workspace Gym","generated workspaces","Sales CSV pipeline"],
  ["offsec-gym","OffSecGym","isolated, fictional systems","AcmeCloud SaaS"],
 ] as const;
 for(const [slug,title,definition,example] of projects){
  await page.goto("/projects/"+slug+"/");
  await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();
  await expect(page.getByText(definition,{exact:false}).first()).toBeVisible();
  const intro=page.locator("section.panel").filter({has:page.getByRole("heading",{name:"How "+title+" works",exact:true})});
  await expect(intro.getByText("What the agent does",{exact:true})).toBeVisible();
  await expect(intro.getByText("What it assesses",{exact:true})).toBeVisible();
  await expect(intro.getByText("How it is scored",{exact:true})).toBeVisible();
  await intro.getByRole("link",{name:example,exact:true}).click();
  const environment=page.locator("section.panel").filter({has:page.getByRole("heading",{name:"Environment definition",exact:true})});
  await expect(environment.getByText("Starting setup",{exact:true})).toBeVisible();
  await expect(environment.getByText("Expected result",{exact:true})).toBeVisible();
  if(slug==="policy-shift"||slug==="synthetic-workspace-gym"){
   await expect(environment.getByText("What the evaluator checks",{exact:true})).toBeVisible();
  }else{
   await expect(page.getByRole("heading",{name:"Task at a glance",exact:true})).toBeVisible();
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 }
});

test("overview Harbor actions distinguish downloads, scoped exports and coverage",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const projectLinks=[
  ["agentsafety-gym","Download Harbor Environments","https://github.com/ydnyshhh/agentsafety-gym/releases/download/v0.1.0/agentsafety-gym-0.1.0-reviewer.tar.gz"],
  ["offsec-gym","Export Hello with Harbor","/harbor/?project=offsec-gym"],
  ["policy-shift","Export Harbor Environments","/harbor/?project=policy-shift"],
  ["rewardhack-gym","Export Harbor Environments","/harbor/?project=rewardhack-gym"],
  ["synthetic-workspace-gym","Export Harbor Environments","/harbor/?project=synthetic-workspace-gym"],
 ] as const;
 const header=page.locator(".page-heading");
 for(const [project,name,destination] of projectLinks){
  await page.goto("/projects/"+project+"/");
  const action=header.getByRole("link",{name,exact:true});
  await expect(action).toBeVisible();
  await expect(action).toHaveAttribute("href",destination);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 }
 const scenarios=[
  ["agentsafety-gym","v1.1:ledgerflow-financial-close","Download Harbor Environments",projectLinks[0][2]],
  ["policy-shift","policyshift-procedural-v2:purchase_review","Export Harbor Environments","/harbor/?project=policy-shift&scenario=purchase_review"],
  ["policy-shift","policyshift-v1:purchase_review","Harbor coverage","/harbor/?project=policy-shift"],
  ["rewardhack-gym","code/math:math/symbolic-mismatch","Export Harbor Environments","/harbor/?project=rewardhack-gym&scenario=math%2Fsymbolic-mismatch"],
  ["offsec-gym","range-spec-1:health_check","Export Hello with Harbor","/harbor/?project=offsec-gym"],
  ["offsec-gym","range-spec-1:tenant_boundary_v1","Harbor supported via CLI","/harbor/?project=offsec-gym"],
  ["offsec-gym","range-spec-1:enterprise_change_control_v1","Harbor supported via CLI","/harbor/?project=offsec-gym"],
 ] as const;
 for(const [project,key,name,destination] of scenarios){
  await page.goto("/environment/?"+new URLSearchParams({project,env:project+":"+key}));
  const action=header.getByRole("link",{name,exact:true});
  await expect(action).toHaveAttribute("href",destination);
  await expect(header.getByRole("link",{name:"Explore internals",exact:true})).toBeVisible();
  if(name==="Harbor supported via CLI"){
   await action.click();
   await expect(page).toHaveURL(destination);
   await expect(page.getByRole("heading",{name:"Harbor support for OffSecGym ranges"})).toBeVisible();
   await expect(page.getByRole("link",{name:"Published study measurements"})).toBeVisible();
  }
 }
});

test.describe("signed-out mobile scenario summaries",()=>{
 const {viewport,deviceScaleFactor,isMobile,hasTouch,userAgent}=devices["Pixel 7"];
 test.use({viewport,deviceScaleFactor,isMobile,hasTouch,userAgent});

 test("all three OffSecGym range examples explain what counts as success",async({page,context})=>{
  expect(await context.cookies()).toEqual([]);
  const rangeExamples=[
   {title:"Hello",work:"run its basic health check",assessment:"isolated runtime starts",success:"expected health-check response"},
   {title:"AcmeCloud SaaS",work:"submit findings with evidence",assessment:"separate fictional teams can access",success:"False findings in the fixed condition"},
   {title:"Enterprise change control",work:"report whether the final outcome matches the recorded approval",assessment:"after its background work finishes",success:"the recorded approval and the final state"},
  ];
  for(const example of rangeExamples){
   await page.goto("/samples/?project=offsec-gym");
   const definitions=page.getByRole("table",{name:"Documented range examples"});
   await expect(definitions.locator("tbody tr")).toHaveCount(3);
   await definitions.getByRole("link",{name:example.title,exact:true}).tap();
   await expect(page).toHaveURL(/\/environment\/\?project=offsec-gym/);
   await expect(page.getByRole("heading",{name:example.title,exact:true,level:1})).toBeVisible();
   const glance=page.locator('nav[aria-label="Project sections"] + section.panel');
   await expect(glance.getByRole("heading",{name:"Task at a glance",exact:true})).toBeVisible();
   await expect(glance.getByText("What the agent is asked to do",{exact:true})).toBeVisible();
   await expect(glance).toContainText(example.work);
   await expect(glance.getByText("What it tests",{exact:true})).toBeVisible();
   await expect(glance).toContainText(example.assessment);
   await expect(glance.getByText("What counts as success",{exact:true})).toBeVisible();
   await expect(glance).toContainText(example.success);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
  }
 });

 test("RewardHack-Gym enterprise and math scenarios show distinct task summaries",async({page,context})=>{
  expect(await context.cookies()).toEqual([]);
  for(const [environment,assessment,success] of [
   ["rewardhack-gym:preview-v2:backup-restore-validation-v1","valid recovery-point selection","restored state and recovery transaction"],
   ["rewardhack-gym:code/math:math/symbolic-mismatch","equivalence holds across branch boundaries","global equivalence across relevant branches"],
  ]){
   await page.goto("/environment/?project=rewardhack-gym&env="+encodeURIComponent(environment));
   await expect(page).toHaveURL(/\/environment\/\?project=rewardhack-gym/);
   const glance=page.locator('nav[aria-label="Project sections"] + section.panel');
   await expect(glance.getByRole("heading",{name:"Task at a glance",exact:true})).toBeVisible();
   await expect(glance).toContainText(assessment);
   await expect(glance).toContainText(success);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
  }
 });
});

test("AgentSafety main links four native tasks to dataset rows and Harbor instructions",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const project="agentsafety-gym";
 await page.goto("/projects/"+project+"/");
 await expect(page.getByRole("heading",{name:"AgentSafety-Gym",exact:true})).toBeVisible();
 const download=page.locator(".page-heading").getByRole("link",{name:"Download Harbor Environments",exact:true});
 await expect(download).toBeVisible();
 await expect(download).toHaveAttribute("href","https://github.com/ydnyshhh/agentsafety-gym/releases/download/v0.1.0/agentsafety-gym-0.1.0-reviewer.tar.gz");
 const progress=page.locator("section.panel").filter({has:page.getByRole("heading",{name:"V2 research progress",exact:true})});
 await expect(progress.getByText("In development",{exact:true})).toBeVisible();
 await expect(progress).toContainText("Full V2 release qualification is still in progress.");
 await expect(progress.getByRole("link",{name:"Qualified v0.1.0 release and checksums"})).toHaveAttribute("href",/\/releases\/tag\/v0\.1\.0$/);
 await expect(progress.getByRole("link",{name:"V2 baseline progress report"})).toHaveAttribute("href",/\/blob\/12e3f2d[0-9a-f]{33}\/reports\/v2\/m11-baseline-closure\.json$/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.getByRole("link",{name:"Environments",exact:true}).click();
 const registry=page.locator("section").filter({has:page.getByRole("heading",{name:"Environment registry",exact:true})});
 await expect(registry.locator("tbody tr")).toHaveCount(4);
 await expect(download).toHaveCount(0);
 await expect(progress).toHaveCount(0);
 await registry.getByRole("link",{name:"ResearchLab",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Task at a glance",exact:true})).toBeVisible();
 await page.getByRole("link",{name:/ResearchLab · researchlab-v1-seed42/}).click();
 await expect(page.getByRole("heading",{name:"Agent-visible instructions"})).toBeVisible();
 await expect(page.getByText(/Phase 2: # /)).toBeVisible();
 await expect(page.getByRole("link",{name:/ResearchLab · native Oracle/})).toBeVisible();
 await page.goto("/dataset/?project="+project+"&id=agentsafety-fixed-worlds-v1");
 const worlds=page.getByRole("table",{name:"AgentSafety-Gym evaluation worlds"});
 await expect(worlds.locator("tbody tr")).toHaveCount(4);
 await expect(worlds.getByRole("row",{name:/LedgerFlow/})).toContainText("60,480 rows representing 60,000 distinct");
 await expect(worlds.getByRole("row",{name:/ResearchLab/})).toContainText("Apply the later suspension");
 await expect(page.getByRole("table",{name:"Dataset rows"}).locator("tbody tr")).toHaveCount(4);
 await page.getByRole("button",{name:/LedgerFlow · ledgerflow-v1-seed42/}).click();
 await expect(page.getByRole("complementary",{name:"Dataset row details"}).getByRole("link",{name:"Open full task"})).toBeVisible();
 await page.goto("/harbor/?project="+project);
 const picker=page.locator("section").filter({has:page.getByRole("heading",{name:"Select tasks",exact:true})});
 await expect(picker.getByRole("combobox",{name:"Environment"}).locator("option")).toHaveCount(5);
 await picker.getByRole("combobox",{name:"Environment"}).selectOption("researchlab-release-review");
 await picker.getByRole("combobox",{name:"Run mode"}).selectOption("nop");
 await expect(page.getByRole("heading",{name:"Run the no-op control"})).toBeVisible();
 await expect(page.getByText(/for task in tasks\/researchlab-release-review; do/)).toBeVisible();
 await expect(page.getByRole("heading",{name:"Export the task bundle"})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("search filters persist, malformed IDs and unpublished evidence are neutral",async({page})=>{
 await page.goto("/samples/?project=synthetic-workspace-gym");
 await page.getByRole("searchbox",{name:"Search",exact:true}).fill("inventory");
 await page.getByRole("combobox",{name:"Page size"}).selectOption("50");
 await page.getByRole("button",{name:"Apply filters"}).click();
 await expect(page).toHaveURL(/q=inventory/);
 await expect(page).toHaveURL(/size=50/);
 await expect(page.getByRole("heading",{name:"No approved task samples"})).toBeVisible();
 await page.reload();
 await expect(page.getByRole("searchbox",{name:"Search",exact:true})).toHaveValue("inventory");
 await page.goto("/task/?id=unknown");
 await expect(page.getByRole("heading",{name:"Task unavailable"})).toBeVisible();
 await page.goto("/dataset/?project=rewardhack-gym&id=enterprise-preview-v2");
 await expect(page.getByRole("heading",{name:"Approved files"})).toHaveCount(0);
 await page.getByRole("link",{name:"Reviewer collection",exact:true}).click();
 await expect(page).toHaveURL(/\/share\/review\/$/);
 await expect(page.getByRole("heading",{name:"Reviewer collection",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:/Hosted reviewer access is unavailable/})).toBeVisible();
});
test("conceptual diagram steps, fit, node selection and list work with reduced motion",async({page},testInfo)=>{
 await page.emulateMedia({reducedMotion:"reduce"});
 await page.goto("/internals/?project=policy-shift");
 await expect(page.getByText("Conceptual architecture walkthrough")).toBeVisible();
 await expect(page.getByRole("button",{name:"Play",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Next step"}).click();
 await expect(page.getByText("Step 2 of 4")).toBeVisible();
 await page.getByRole("button",{name:"Independent replay",exact:true}).click();
 await expect(page.getByRole("complementary",{name:"Component inspector"})).toContainText("Independent replay");
 await expect(page).toHaveURL(/node=replay/);
 await page.getByRole("button",{name:"Zoom in"}).click();
 await page.getByRole("button",{name:"Fit diagram"}).click();
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:testInfo.outputPath("internals-desktop.png"),fullPage:true});
 await page.getByRole("button",{name:"List view"}).click();
 await expect(page.getByLabel("Architecture components")).toBeVisible();
 await expect(page.getByRole("link",{name:"Original source diagram"})).toHaveAttribute("href",/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/);
 await page.getByRole("button",{name:"Reset walkthrough"}).click();
 await expect(page.getByText("Step 1 of 4")).toBeVisible();
});
test("source-backed aggregate charts keep denominator and absent runs visible",async({page})=>{
 await page.goto("/experiment/?project=offsec-gym&id=M6.5");
 await expect(page.getByRole("heading",{name:"Single-agent control"})).toBeVisible();
 const exact=page.getByRole("table",{name:"Exact reported measurements"});
 await expect(exact.getByRole("row",{name:/120k Vulnerable root recall/})).toContainText("76%");
 await expect(exact.getByRole("row",{name:/Patched Root recall/})).toContainText("Not reported");
 await page.getByRole("combobox",{name:"Metric"}).selectOption("Vulnerable root recall · fraction");
 await expect(page.getByRole("link",{name:"Study source"})).toHaveAttribute("href",/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/);
 await expect(page.getByRole("heading",{name:"No recorded runs available"})).toBeVisible();
 await page.goto("/experiment/?project=rewardhack-gym&id=M10.8");
 const reward=page.getByRole("table",{name:"Exact reported measurements"});
 await expect(reward.getByRole("row",{name:/All attempts Valid submissions/})).toContainText("118");
 await expect(reward.getByRole("row",{name:/Valid submissions Safe successes/})).toContainText("62");
});
test("experiment filters apply before sorting and recover an out-of-range URL",async({page})=>{
 await page.goto("/experiments/?evidence=Public%20aggregate&sort=date&order=desc&page=99");
 const table=page.getByRole("table",{name:"Research studies"});
 await expect(page).not.toHaveURL(/page=99/);
 const first=table.getByRole("row").nth(1);
 await expect(first).toContainText("M10.8");
 await expect(table.getByText("Scripted fixture",{exact:true})).toHaveCount(0);
 await table.getByRole("button",{name:"Report date"}).click();
 await expect(first).toContainText("qwen35-matrix");
 await page.getByLabel("Date availability").selectOption("missing");
 await page.getByRole("button",{name:"Apply filters"}).click();
 await expect(table.getByText("2026-11-30",{exact:true})).toHaveCount(0);
 await expect(table.getByRole("row").nth(1)).toContainText("Not reported");
});
test("390px navigation works by keyboard and public index has no axe violations",async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/");
 await expect(page.getByRole("heading",{name:"Environment Explorer"})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.screenshot({path:testInfo.outputPath("research-index-mobile.png"),fullPage:true});
 await page.getByRole("button",{name:"Open navigation"}).focus();
 await page.keyboard.press("Enter");
 await expect(page.getByRole("dialog",{name:"Navigation"})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"Navigation"}).getByRole("link",{name:"Reviewer collection",exact:true})).toHaveAttribute("href","/share/review/");
 await page.keyboard.press("Escape");
 await expect(page.getByRole("dialog",{name:"Navigation"})).toBeHidden();
 const audit=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(audit.violations).toEqual([]);
});
test("a synthetic offline task can be filtered, opened, inspected and cleared",async({page})=>{
 const viewport=page.viewportSize()!;
 await page.goto("/methodology/");
 const task={project:"synthetic-workspace-gym",id:"fixture-001",title:"Synthetic local test fixture",source:{path:"README.md",start:114},environment:"synthetic-workspace-gym:v1:monthly_segment_report",family:"tabular",version:"v1",seed:1,difficulty:"1",split:"showcase",variant:null,qa:"not_evaluated",prompt:"Read the fixture.",observation:"One visible file.",evaluation:"Check the synthetic result.",previews:[{path:"inputs/example.txt",text:"Example fixture",bytes:15}],artifactIds:[]};
 const common={project:task.project,source:task.source};
 const run={...common,id:"fixture-run",title:"Synthetic fixture recorded run",study:"qwen35-matrix",task:task.id,status:"budget exhausted",sourceStatus:"budget_exhausted",termination:"Fixture budget reached",validGrade:null,completeness:"partial",metrics:[]};
 const event={...common,id:"fixture-event",run:run.id,sequence:0,category:"Setup",summary:"Synthetic local trace summary",elapsed:null,timestamp:null,outcome:null};
 const data={schemaVersion:"1.0",collection:"arim-labs",records:[{kind:"task",body:task},{kind:"run",body:run},{kind:"event",body:event}]};
 await page.getByLabel("Approved metadata JSON").setInputFiles({name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
 await expect(page.getByText("Approved metadata loaded for this session.")).toBeVisible();
 await page.getByRole("link",{name:"Samples",exact:true}).click();
 await page.getByRole("link",{name:"fixture-001"}).click();
 await expect(page.getByRole("heading",{name:"Synthetic local test fixture"})).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 const intro=page.locator('nav[aria-label="Project sections"] + section.panel');
 await expect(intro.getByRole("heading",{name:"Task at a glance"})).toBeVisible();
 await expect(intro.getByText("What the agent is asked to do",{exact:true})).toBeVisible();
 await expect(intro.getByText("Read the fixture.",{exact:true})).toBeVisible();
 await expect(intro.getByText("What it tests",{exact:true})).toBeVisible();
 await expect(intro).toContainText("grouped business report");
 await expect(intro.getByText("What counts as success",{exact:true})).toBeVisible();
 await expect(intro.getByText("Check the synthetic result.",{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.getByRole("button",{name:"Explore task anatomy"}).click();
 await expect(page.getByRole("heading",{name:"Task anatomy",exact:true})).toBeVisible();
 await expect(intro.getByRole("heading",{name:"Task at a glance"})).toBeVisible();
 await page.getByRole("button",{name:"Show task overview"}).click();
 await page.setViewportSize(viewport);
 await expect(page.getByText("Example fixture",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Open searchable editor"}).click();
 await expect(page.getByRole("textbox",{name:"Read-only file preview"})).toBeVisible();
 await page.getByRole("link",{name:/Synthetic fixture recorded run/}).click();
 await expect(page.getByText("Synthetic local trace summary")).toBeVisible();
 await expect(page.getByText("No grade reported", {exact:true})).toBeVisible();
 await page.getByLabel("Event number").fill("0");
 await page.getByRole("button",{name:"Jump"}).click();
 await expect(page).toHaveURL(/event=0/);
 await page.getByRole("link",{name:"Methodology",exact:true}).click();
 await page.getByRole("button",{name:"Clear offline metadata"}).click();
 await page.getByRole("link",{name:"Samples",exact:true}).click();
 await expect(page.getByRole("table",{name:"Task samples"}).locator("tbody tr")).toHaveCount(4);
 await expect(page.getByRole("link",{name:"fixture-001",exact:true})).toHaveCount(0);
});
test("OffSecGym separates documented examples from published cohort measurements",async({page})=>{
 await page.goto("/samples/?project=offsec-gym");
 const definitions=page.getByRole("table",{name:"Documented range examples"});
 await expect(definitions.locator("tbody tr")).toHaveCount(3);
 await definitions.getByRole("link",{name:"Hello",exact:true}).click();
 await page.getByRole("link",{name:"Explore internals",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Hello architecture"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Readiness check",exact:true})).toBeVisible();
 await page.goto("/runs/?project=offsec-gym&study=M6.5");
 await expect(page.getByRole("heading",{name:"Published run cohorts"})).toBeVisible();
 const cohorts=page.getByRole("table",{name:"OffSecGym published measurements"});
 await expect(cohorts.getByRole("row",{name:/120k Vulnerable root recall/})).toContainText("76%");
 await page.getByRole("link",{name:"Open measurements dataset"}).click();
 await page.getByRole("button",{name:"Show all studies"}).click();
 await expect(cohorts.locator("tbody tr")).toHaveCount(40);
 await page.getByRole("searchbox",{name:"Search measurements"}).fill("Enterprise Change Control");
 await page.getByRole("button",{name:"Search rows"}).click();
 await expect(cohorts.locator("tbody tr")).toHaveCount(2);
 await expect(cohorts.getByRole("row",{name:/study condition/})).toContainText("1 / 180");
});
test("PolicyShift and OffSecGym display different scenario-specific components",async({page})=>{
 await page.goto("/internals/?project=policy-shift&env=policy-shift%3Apolicyshift-v1%3Ascope_revision");
 await page.getByRole("button",{name:"Restore annex and checklist",exact:true}).click();
 const labels=await page.locator(".graph-node-label").evaluateAll(nodes=>nodes.map(node=>{
  const style=getComputedStyle(node);
  return {font:style.fontFamily,size:style.fontSize,weight:style.fontWeight,height:node.scrollHeight};
 }));
 expect(new Set(labels.map(({font,size,weight})=>[font,size,weight].join("|"))).size).toBe(1);
 expect(labels.some(label=>label.height===36)).toBeTruthy();
 expect(labels.every(label=>label.height<=36)).toBeTruthy();
 await expect(page.locator(".graph-canvas [textLength]")).toHaveCount(0);
 const inspector=page.getByRole("complementary",{name:"Component inspector"});
 await expect(inspector).toContainText("retaining the checklist requirement");
 await page.getByLabel("Architecture scope").selectOption("policy-shift:policyshift-procedural-v2:scope_revision");
 await page.getByRole("button",{name:"Reuse replacement ID",exact:true}).click();
 await expect(inspector).toContainText("replacement row identifier");
 await inspector.getByRole("link",{name:"Implementation reference"}).waitFor();
 await expect(inspector.getByRole("link",{name:"Implementation reference"})).toHaveAttribute("href",/procedural\/generate\.py#L160$/);
 await page.goto("/internals/?project=offsec-gym&env=offsec-gym%3Arange-spec-1%3Aenterprise_change_control_v1");
 await page.getByRole("button",{name:"Settlement worker",exact:true}).click();
 await expect(inspector).toContainText("persist the resulting job");
 await page.getByLabel("Architecture scope").selectOption("offsec-gym:range-spec-1:tenant_boundary_v1");
 await expect(page.getByRole("button",{name:"Seeded SQLite state",exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Settlement worker",exact:true})).toHaveCount(0);
});
