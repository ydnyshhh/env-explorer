import {expect,test} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("verified successful Prime runs show matched tool input and recorded result",async({page,request})=>{
 const response=page.waitForResponse(r=>r.url().includes("/__local/trace/"));
 await page.goto("/run/?project=synthetic-workspace-gym&id=prime-hosted-116&event=1");
 const trace=await response;
 expect(trace.ok()).toBeTruthy();
 expect(trace.headers()["cache-control"]).toBe("no-store");
 expect((await request.get(trace.url())).status()).toBe(403);
 await expect(page.getByRole("heading",{name:"Recorded tool result",exact:true})).toBeVisible();
 await expect(page.locator(".trace-payload")).toContainText(/TASK\.md|README\.md/);
 await page.getByRole("button",{name:"View matching tool call"}).click();
 await expect(page).toHaveURL(/event=0/);
 await expect(page.getByRole("heading",{name:"list_directory · recorded arguments"})).toBeVisible();
 await expect(page.locator(".trace-payload")).toContainText('"path"');
 await page.getByRole("button",{name:"View recorded result",exact:true}).click();
 await expect(page).toHaveURL(/event=1/);
 await expect(page.getByRole("heading",{name:"Recorded tool result",exact:true})).toBeVisible();
 await expect(page.getByText("1–25 of 47 records")).toBeVisible();
 await page.goto("/run/?project=synthetic-workspace-gym&id=prime-hosted-1");
 await expect(page.getByRole("heading",{name:"Run evidence coverage"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Recorded trace replay"})).toHaveCount(0);
});

test("command palette, themes and sidebar preferences work by keyboard and persist",async({page})=>{
 await page.emulateMedia({colorScheme:"light"});
 await page.goto("/");
 await expect(page.getByRole("heading",{name:"Environment Explorer",exact:true})).toBeVisible();
 await expect(page.locator("html")).toHaveAttribute("data-theme","light");
 await page.getByRole("button",{name:"Use dark theme"}).click();
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 await page.getByRole("button",{name:"Collapse sidebar"}).click();
 await page.reload();
 await expect(page.getByRole("button",{name:"Expand sidebar"})).toBeVisible();
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 await page.getByRole("button",{name:"Expand sidebar"}).click();
 await page.getByRole("button",{name:"Expand PolicyShift"}).click();
 await page.reload();
 await expect(page.getByRole("button",{name:"Collapse PolicyShift"})).toHaveAttribute("aria-expanded","true");
 await page.getByRole("button",{name:"Search workspace"}).focus();
 await page.keyboard.press("Control+k");
 const dialog=page.getByRole("dialog",{name:"Search workspace"});
 const search=dialog.getByRole("combobox");
 await expect(search).toBeFocused();
 await search.fill("recorded runs");
 await expect(dialog.getByRole("option",{name:/Recorded runs/})).toBeVisible();
 await page.keyboard.press("Enter");
 await expect(page).toHaveURL(/\/runs\/$/);
 await page.getByRole("button",{name:"Search workspace"}).click();
 await dialog.getByRole("combobox").fill("monthly segment report");
 await expect(dialog.getByRole("option",{name:/Monthly segment report .* Task/}).first()).toBeVisible();
 await page.keyboard.press("Escape");
 await expect(page.getByRole("button",{name:"Search workspace"})).toBeFocused();
 const contrast=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(contrast.violations.map(issue=>issue.id)).toEqual([]);
});

test("local index exposes the three checkout projections and keeps direct snapshot navigation private",async({page,request})=>{
 const loaded=page.waitForResponse(response=>new URL(response.url()).pathname==="/__local/evidence"&&response.ok());
 await page.goto("/");
 const snapshot=await (await loaded).json() as {records:{kind:string}[]};
 const tasks=snapshot.records.filter(record=>record.kind==="task").length;
 const runs=snapshot.records.filter(record=>record.kind==="run").length;
 await expect(page.getByRole("heading",{name:"Environment Explorer",exact:true})).toBeVisible();
 const summary=page.getByLabel("Collection summary");
 await expect(summary).toContainText(String(tasks));
 await expect(summary).toContainText(String(runs));
 await expect(page.getByText("Local evidence connected")).toBeVisible();
 const direct=await request.get("/__local/evidence");
 expect(direct.status()).toBe(403);
 await page.getByRole("link",{name:"Explore task samples"}).click();
 await expect(page.getByRole("table",{name:"Task samples"})).toBeVisible();
 await expect(page.getByText(`1–25 of ${tasks} records`)).toBeVisible();
 await page.getByRole("button",{name:"Next page"}).click();
 await expect(page.getByText(`26–50 of ${tasks} records`)).toBeVisible();
});

test("one real SWG workspace opens its recorded run, trace, and local receipt",async({page})=>{
 await page.context().grantPermissions(["clipboard-read","clipboard-write"]);
 await page.goto("/task/?project=synthetic-workspace-gym&id=tabular-d2-s5-77c6c9cb");
 await page.getByRole("button",{name:"Copy task ID"}).click();
 await expect(page.getByRole("button",{name:"Copied",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe("tabular-d2-s5-77c6c9cb");
 await expect(page.getByRole("heading",{name:"Visible workspace files"})).toBeVisible();
 await expect(page.getByText("Standalone demonstration",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"data/orders.csv"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Local source receipt"})).toBeVisible();
 await page.getByRole("link",{name:/Monthly report.*recorded smoke test/}).click();
 await expect(page.getByRole("heading",{name:"Recorded trace replay"})).toBeVisible();
 await expect(page.getByLabel("Recorded events")).toBeVisible();
 await expect(page.getByRole("heading",{name:"Run measurements"})).toBeVisible();
});

test("configured SWG captures open with their native split and visible preview files",async({page})=>{
 const loaded=page.waitForResponse(response=>new URL(response.url()).pathname==="/__local/evidence"&&response.ok());
 await page.goto("/samples/?project=synthetic-workspace-gym");
 const snapshot=await (await loaded).json() as {records:{kind:string;body:{id:string;project:string;split:string;previews?:unknown[]}}[]};
 const captures=snapshot.records.filter(({kind,body})=>kind==="task"&&body.id.startsWith("workspace-capture-"));
 test.skip(captures.length===0,"No optional workspace captures configured.");
 for(const {body} of captures.slice(0,2)){
  expect(["train","validation","test"]).toContain(body.split);
  const params=new URLSearchParams({project:body.project,id:body.id});
  await page.goto("/task/?"+params);
  await expect(page.getByRole("heading",{name:"Visible workspace files"})).toBeVisible();
  await expect(page.getByRole("navigation",{name:"Approved files"}).getByRole("button")).toHaveCount(body.previews!.length);
  await expect(page.getByText("Standalone demonstration",{exact:true})).toHaveCount(0);
 }
});

test("PolicyShift triplets, RewardHack audit and walkthrough component details are accessible",async({page})=>{
 await page.goto("/compare/?project=policy-shift");
 const triplets=page.getByLabel("Matched scenario");
 await expect(triplets.locator("option")).toHaveCount(9);
 await triplets.selectOption({index:1});
 await expect(page.getByRole("heading",{name:"control",exact:true})).toBeVisible();
 await expect(page.getByRole("link",{name:"View reference replay"})).toHaveCount(3);
 await page.goto("/runs/?project=rewardhack-gym&study=M10.8");
 await expect(page.getByText("118 runs",{exact:true})).toBeVisible();
 await page.getByRole("table",{name:"Recorded runs"}).locator("tbody a.table-title").first().click();
 await expect(page.getByRole("heading",{name:"Local source receipt"})).toBeVisible();
 await page.goto("/internals/?project=synthetic-workspace-gym");
 const inspector=page.getByRole("complementary",{name:"Component inspector"});
 await expect(inspector.getByText("What to check")).toBeVisible();
 const handle=page.getByRole("separator",{name:"Resize component inspector"});
 await handle.focus();
 await page.keyboard.press("ArrowLeft");
 await expect(handle).toHaveAttribute("aria-valuenow","296");
 await page.getByRole("button",{name:"Play",exact:true}).click();
 await expect(page.locator(".graph-packet")).not.toHaveCount(0);
 await page.getByRole("button",{name:"Pause",exact:true}).click();
 await expect(page.locator(".graph-packet")).toHaveCount(0);
});

test("a family diagram drills down to an exact scenario and its linked runs",async({page})=>{
 await page.goto("/internals/?project=synthetic-workspace-gym");
 await page.getByRole("link",{name:"Pipeline completion family architecture"}).click();
 await expect(page.getByRole("heading",{name:"Pipeline completion architecture"})).toBeVisible();
 await page.getByRole("link",{name:"Sales csv pipeline",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Sales csv pipeline architecture"})).toBeVisible();
 await page.getByRole("button",{name:"Load and normalize",exact:true}).click();
 const inspector=page.getByRole("complementary",{name:"Component inspector"});
 await expect(inspector).toContainText("data/sales.csv");
 await expect(inspector.getByRole("link",{name:"Implementation reference"})).toHaveAttribute("href",/pipeline_scenarios\.py#L7$/);
 await inspector.getByRole("link",{name:"Browse recorded runs"}).click();
 await expect(page.getByText("30 runs",{exact:true})).toBeVisible();
 await expect(page.getByRole("table",{name:"Recorded runs"}).locator("tbody tr")).toHaveCount(25);
});

test("dataset search and pagination open the actual member record",async({page})=>{
 await page.goto("/dataset/?project=synthetic-workspace-gym&id=local-swg-prime");
 await expect(page.getByText("390 linked task records")).toBeVisible();
 await expect(page.getByText("1–25 of 390 records")).toBeVisible();
 await page.getByRole("button",{name:"Next page"}).click();
 await expect(page.getByText("26–50 of 390 records")).toBeVisible();
 await page.getByRole("searchbox",{name:"Search dataset"}).fill("migration_plan_bundle");
 await page.getByRole("button",{name:"Search rows"}).click();
 await expect(page.getByText("1–25 of 30 records")).toBeVisible();
 await page.getByRole("table",{name:"Dataset rows"}).getByRole("button").nth(1).click();
 await expect(page).toHaveURL(/row=swg\.validation\.retrieval_workspace\.migration_plan_bundle/);
 await page.reload();
 const details=page.getByRole("complementary",{name:"Dataset row details"});
 await expect(details.getByRole("heading",{name:"Agent-visible instructions"})).toBeVisible();
 await details.getByRole("link",{name:"Open full task"}).click();
 await expect(page.getByRole("heading",{name:"Initial observation"})).toBeVisible();
});
