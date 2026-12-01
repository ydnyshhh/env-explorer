import {expect,test,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {prepareHostedFixture} from "./hosted-fixture";

const hosted=process.env.EXPLORER_TEST_HOSTED_UI==="1";
const directory=process.env.EXPLORER_TEST_TRACE_FIXTURE;
const metadata=process.env.EXPLORER_TEST_REVIEW_METADATA;
const task="/task/?project=synthetic-workspace-gym&id=toy-task-1";
const runs="&anatomy=execution&anatomyRun=";
const fixtureStage=(stage:string)=>`${task}&anatomy=${stage}`;
const stageButton=(page:Page,name:RegExp)=>page.getByRole("button",{name}).and(page.locator("[aria-controls=anatomy-inspector]"));
const inspector=(page:Page)=>page.locator("#anatomy-inspector");

async function restrictToLoopback(page:Page,baseURL:string|undefined,api?:string){
 const origin=new URL(baseURL!).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 await page.route("**/*",route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
}

test("approved offline anatomy separates approved files, execution, submission and evaluation",async({page,baseURL},testInfo)=>{
 test.skip(hosted||!metadata,"Use the prepared synthetic offline metadata fixture.");
 await restrictToLoopback(page,baseURL);
 const approved=await readFile(resolve(metadata!),"utf8");
 expect(approved).not.toContain("unapproved-anatomy-preview");
 expect(approved).not.toContain("inputs/other.txt");
 await page.goto("/methodology/");
 await page.getByLabel("Approved metadata JSON").setInputFiles(resolve(metadata!));
 await expect(page.getByText("Approved metadata loaded for this session.")).toBeVisible();
 await page.getByRole("link",{name:"Samples",exact:true}).first().click();
 await page.getByRole("link",{name:"Toy Task 1",exact:true}).click();
 await page.getByRole("button",{name:"Explore task anatomy"}).click();
 await expect(page).toHaveURL(/anatomy=specification/);
 await expect(page.getByRole("heading",{name:"Task anatomy"})).toBeVisible();
 await expect(page.getByRole("list",{name:"Task lifecycle stages"}).getByRole("button")).toHaveCount(5);
 await expect(inspector(page).getByText("Documented contract",{exact:true})).toBeVisible();
 await expect(inspector(page).getByText("Format the toy report.",{exact:true})).toBeVisible();
 await expect(page.getByText("Approved offline evidence",{exact:true})).toBeVisible();
 const interfaceDownload=page.waitForEvent("download");
 await page.getByRole("button",{name:"Download task contract (JSON)"}).click();
 const interfaceFile=await (await interfaceDownload).path();
 const contract=JSON.parse(await readFile(interfaceFile,"utf8"));
 expect(contract.schemaVersion).toBe("environment-explorer/task-interface/1.0");
 expect(contract.identity).toMatchObject({project:"synthetic-workspace-gym",taskId:"toy-task-1"});
 expect(contract.qualification.trainingReadiness).toBeNull();
 expect(contract).not.toHaveProperty("prompt");
 const initial=stageButton(page,/Initial environment state/);
 await initial.focus();
 await initial.press("Enter");
 await expect(initial).toHaveAttribute("aria-pressed","true");
 await expect(page.getByRole("navigation",{name:"Approved files"}).getByRole("button")).toHaveText("inputs/report.txt");
 await expect(inspector(page)).toContainText("15 of 15 bytes available");
 await expect(inspector(page)).toContainText("Blank report.");
 await expect(inspector(page)).toContainText("Sample heading");
 await expect(page.locator("body")).not.toContainText("unapproved-anatomy-preview");
 const storage=await page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}}));
 expect(storage).not.toContain("Sample heading");
 expect(storage).not.toContain("unapproved-anatomy-preview");
 await page.screenshot({path:testInfo.outputPath("task-anatomy-approved-workspace.png"),fullPage:true,animations:"disabled"});

 await stageButton(page,/Agent execution/).click();
 const selector=page.getByLabel("Linked recorded run"), runSelection=page.getByRole("region",{name:"Linked run selection"});
 await expect(runSelection).toContainText("1–25 of 27 records");
 await runSelection.getByRole("button",{name:"Next page"}).click();
 await expect(runSelection).toContainText("26–27 of 27 records");
 await selector.selectOption("toy-run-1");
 await expect(inspector(page).getByText("Partial projected trace")).toBeVisible();
 await expect(inspector(page).getByRole("heading",{name:"Recorded event summary"})).toBeVisible();
 await expect(inspector(page).getByRole("link",{name:"Open run and trace inspector"})).toHaveAttribute("href",/\/run\/\?project=synthetic-workspace-gym&id=toy-run-1$/);
 await selector.selectOption("toy-summary-run");
 await expect(page).toHaveURL(/anatomyRun=toy-summary-run/);
 await expect(inspector(page).getByText("No grade reported",{exact:true})).toBeVisible();
 await expect(inspector(page).getByText("truncated",{exact:true})).toBeVisible();
 await expect(inspector(page).getByText("Detailed trace unavailable for this run.")).toBeVisible();
 await expect(inspector(page).getByRole("heading",{name:"Recorded event summary"})).toHaveCount(0);
 await page.screenshot({path:testInfo.outputPath("task-anatomy-summary-only.png"),fullPage:true,animations:"disabled"});
 const metrics=inspector(page).getByRole("group",{name:"Individual run metrics"});
 await expect(metrics).toContainText("0%");
 await expect(metrics).toContainText("No independent grade recorded");
 await runSelection.getByRole("button",{name:"Previous page"}).click();
 await expect(selector).toHaveValue("toy-summary-run");
 await stageButton(page,/Final state \/ submission/).click();
 await expect(inspector(page)).toContainText("Final artifact contents not available in this projection.");
 await expect(inspector(page)).toContainText("No submission confirmed by this run record");
 await expect(inspector(page)).not.toContainText("Sample heading");
 await page.screenshot({path:testInfo.outputPath("task-anatomy-missing-final-artifact.png"),fullPage:true,animations:"disabled"});
 await stageButton(page,/Trusted evaluation/).click();
 await expect(inspector(page).getByRole("heading",{name:"Individual run outcome"})).toBeVisible();
 await expect(inspector(page).getByRole("link",{name:"Study context for Toy summary run"})).toBeVisible();
 await page.goBack();
 await expect(stageButton(page,/Final state \/ submission/)).toHaveAttribute("aria-pressed","true");
 await page.goForward();
 await expect(stageButton(page,/Trusted evaluation/)).toHaveAttribute("aria-pressed","true");

 await page.getByRole("button",{name:"Use dark theme"}).click();
 await page.emulateMedia({reducedMotion:"reduce"});
 for(const width of [1440,1280,768,390]){
  await page.setViewportSize({width,height:900});
  await expect(inspector(page)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await expect(stageButton(page,/Trusted evaluation/)).toHaveCSS("transition-duration","0s");
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 await page.screenshot({path:testInfo.outputPath("task-anatomy-mobile-dark.png"),fullPage:true,animations:"disabled"});
});

test("task anatomy restores exact deep links and distinguishes documented task tracks",async({page,baseURL})=>{
 test.skip(hosted||!directory,"Use the prepared synthetic loopback evidence fixture.");
 await restrictToLoopback(page,baseURL);
 const local=JSON.parse(await readFile(resolve(directory!,"local-evidence.json"),"utf8"));
 await page.route("**/__local/evidence",route=>route.fulfill({json:local}));
 await page.goto(task+runs+"toy-run-2");
 await expect(inspector(page)).toContainText("The selected run is unavailable for this task.");
 await expect(inspector(page)).not.toContainText("Toy Run 2");
 await expect(page.getByText("Local evidence",{exact:true}).last()).toBeVisible();
 await page.goto(task+runs+"toy-run-1");
 await expect(inspector(page).getByRole("heading",{name:"Toy Run 1",exact:true})).toBeVisible();
 await page.reload();
 await expect(inspector(page).getByRole("heading",{name:"Toy Run 1",exact:true})).toBeVisible();
 await expect(stageButton(page,/Agent execution/)).toHaveAttribute("aria-pressed","true");
 await page.goto(fixtureStage("initial-state").replace("toy-task-1","toy-task-2"));
 await expect(inspector(page)).toContainText("Blank report.");
 await expect(inspector(page)).toContainText("No visible workspace files are available in this projection.");
 await page.goto("/task/?project=offsec-gym&id=toy-task-1&anatomy=execution");
 await expect(page.getByRole("heading",{name:"Task unavailable"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Task anatomy",exact:true})).toHaveCount(0);
 await page.goto("/task/?project=rewardhack-gym&id=toy-output-task&anatomy=execution");
 await expect(inspector(page)).toContainText("The agent produces a code or mathematical response.");
 await expect(inspector(page)).not.toContainText("enterprise controller");
 await page.goto("/task/?project=rewardhack-gym&id=toy-enterprise-task&anatomy=execution");
 await expect(inspector(page)).toContainText("The enterprise controller applies the template’s scoped business actions");
 await expect(inspector(page)).toContainText("No recorded execution is available for this task.");
 const swgTask=local.records.find((row:{kind:string;body:{id:string}})=>row.kind==="task"&&row.body.id==="toy-task-1");
 swgTask.body.version="mismatched-fixture-version";
 await page.goto(fixtureStage("unknown"));
 await expect(page.getByText("Selected stage is unavailable. Showing the task specification.")).toBeVisible();
 await expect(inspector(page)).toContainText("No environment contract matches this exact task version in the current source.");
 await expect(inspector(page)).toContainText("Format the toy report.");
});

test("hosted anatomy obeys reviewer scope and invalidates a revoked selected run",async({browser,page,baseURL})=>{
 test.skip(!hosted||!directory,"Use the disposable hosted reviewer fixture.");
 test.setTimeout(60_000);
 const {api,admin,file,createReviewer}=await prepareHostedFixture(directory!);
 const reviewer=await createReviewer();
 const unassigned=await createReviewer(false);
 try{
  await restrictToLoopback(page,baseURL,api);
  const selected=task+runs+"toy-summary-run";
  await page.goto(selected);
  await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  const outsider=await browser.newPage({baseURL});
  try{
   await restrictToLoopback(outsider,baseURL,api);
   await unassigned.inject(outsider);
   await outsider.goto(selected);
   await expect(outsider.getByRole("heading",{name:"Access has not been granted"})).toBeVisible();
   await expect(outsider.getByText("Toy summary run",{exact:true})).toHaveCount(0);
  }finally{await outsider.close();}
  await reviewer.inject(page);
  const taskRead=page.waitForResponse(response=>response.url().includes("kind=eq.task")&&response.url().includes("source_key=eq.toy-task-1"));
  await page.goto(fixtureStage("initial-state"));
  const readableTask=await (await taskRead).text();
  expect(readableTask).toContain("Sample heading");
  expect(readableTask).not.toContain("unapproved-anatomy-preview");
  expect(readableTask).not.toContain("inputs/other.txt");
  await expect(page.getByRole("navigation",{name:"Approved files"}).getByRole("button")).toHaveText("inputs/report.txt");
  const isFixtureTaskRequest=(url:URL)=>url.origin===api&&url.pathname==="/rest/v1/research_records"&&url.searchParams.get("kind")==="eq.task";
  const summaryRequest=(url:URL)=>isFixtureTaskRequest(url)&&url.searchParams.get("source_key")==="in.(toy-task-1)";
  const fullTask=(url:URL)=>isFixtureTaskRequest(url)&&url.searchParams.get("source_key")==="eq.toy-task-1";
  let excludedFullReads=0;
  await page.route(fullTask,route=>{excludedFullReads++;return route.continue();});
  await page.route(summaryRequest,async route=>{
   const response=await route.fetch();
   const projection=await response.json();
   await route.fulfill({response,json:projection.map((item:{body:{split:string}})=>({...item,body:{...item.body,split:"heldout"}}))});
  });
  await page.reload();
  await expect(page.getByRole("heading",{name:"Task unavailable"})).toBeVisible();
  await expect(page.getByText("Sample heading")).toHaveCount(0);
  expect(excludedFullReads).toBe(0);
  await page.unroute(summaryRequest);
  await page.unroute(fullTask);
  await page.goto(selected);
  await expect(inspector(page).getByRole("heading",{name:"Toy summary run"})).toBeVisible();
  const runRequest=(url:URL)=>url.origin===api&&url.pathname==="/rest/v1/research_records"&&url.searchParams.get("source_key")==="eq.toy-summary-run";
  let release!:()=>void;
  const delayed=new Promise<void>(resolveDelay=>{release=resolveDelay;});
  await page.route(runRequest,async route=>{await delayed;await route.continue().catch(()=>{});});
  try{
   const pending=page.waitForRequest(request=>runRequest(new URL(request.url())));
   await page.reload();
   await pending;
   await page.getByRole("button",{name:"Account"}).click();
   await page.getByRole("button",{name:"Sign out"}).click();
   await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  }finally{release();}
  await expect(page.getByText("Toy summary run",{exact:true})).toHaveCount(0);
  await page.unroute(runRequest);
  const session=await reviewer.signIn();
  await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:reviewer.key,value:JSON.stringify(session)});
  await page.goto(selected);
  await expect(inspector(page).getByRole("heading",{name:"Toy summary run"})).toBeVisible();
  const row=file.payload.find((record:{kind:string;key:string})=>record.kind==="run"&&record.key==="toy-summary-run");
  expect((await admin.rpc("explorer_revoke_record",{collection_slug:"arim-labs",record_uuid:row.id})).error).toBeNull();
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(inspector(page)).toContainText("The selected run is unavailable for this task.");
  await expect(inspector(page).getByRole("heading",{name:"Toy summary run"})).toHaveCount(0);
  await expect(inspector(page).getByRole("group",{name:"Individual run metrics"})).toHaveCount(0);
 }finally{
  await admin.auth.admin.deleteUser(reviewer.id);
  await admin.auth.admin.deleteUser(unassigned.id);
 }
});
