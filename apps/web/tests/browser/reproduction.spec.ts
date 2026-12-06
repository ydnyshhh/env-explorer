import {expect,test} from "@playwright/test";

const tabular="/reproduce/?project=synthetic-workspace-gym&env=synthetic-workspace-gym%3Av1%3Amonthly_segment_report";
const command='uv run --locked --offline --no-dev swg generate --family tabular --scenario monthly_segment_report --count 1 --difficulty 3 --seed 42 --output-dir "{workspace-root}/verified-generated/reviewer-tabular"';

test("reproduction guide separates documented steps and the observed receipt",async({page,context})=>{
 await context.grantPermissions(["clipboard-read","clipboard-write"]);
 await page.goto(tabular);
 await expect(page.getByRole("heading",{name:"Reproduce locally"})).toBeVisible();
 await expect(page.getByText("Locally verified demo",{exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Observed local verification"})).toBeVisible();
 await expect(page.getByText("Standalone evaluator score",{exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Evaluate the saved final workspace"})).toBeVisible();
 await expect(page.getByText("Expected",{exact:false}).first()).toBeVisible();
 await page.getByRole("button",{name:"Copy generate one public workspace"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(command);
 await expect(page.getByRole("link",{name:/cli\.py · 54/})).toHaveAttribute("href",/2fa215c578f84ac7b792bbbeba7451bfbfd803d9\/src\/synthetic_workspace_gym\/cli.py#L54-L63$/);
});

test("inspection-only and unavailable scopes contain no runnable commands",async({page})=>{
 await page.goto("/reproduce/?project=offsec-gym");
 await expect(page.getByText("Historical evidence inspection",{exact:true})).toBeVisible();
 await expect(page.getByText("Evidence inspection only",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:/Copy|Run now|Generate now/})).toHaveCount(0);
 await page.goto("/reproduce/?project=offsec-gym&env=synthetic-workspace-gym%3Av1%3Amonthly_segment_report");
 await expect(page.getByRole("heading",{name:"Reproduction scope unavailable"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Source walkthrough"})).toHaveCount(0);
 await page.goto("/reproduce/?project=synthetic-workspace-gym&guide=missing-guide");
 await expect(page.getByRole("heading",{name:"No audited guide for this selection"})).toBeVisible();
});

test("reproduction steps fit narrow and wide screens",async({page})=>{
 for(const width of [390,768,1280,1440]){
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({colorScheme:width===390?"dark":"light",reducedMotion:"reduce"});
  await page.goto(tabular);
  await expect(page.getByRole("heading",{name:"Local steps"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
});

test("Harbor links projects to their scoped recipes and published evidence",async({page,context})=>{
 await context.grantPermissions(["clipboard-read","clipboard-write"]);
 await page.goto("/");
 await page.getByRole("main").getByRole("link",{name:"Run with Harbor",exact:false}).click();
 await expect(page.getByRole("heading",{name:"Run with Harbor",exact:true})).toBeVisible();

 await page.getByRole("link",{name:"Open PolicyShift instructions"}).click();
 await expect(page.getByRole("heading",{name:"Procedural-v2 benchmark"})).toBeVisible();
 await expect(page.getByText("120 trials",{exact:true})).toBeVisible();
 await page.getByLabel("Scenario").selectOption("purchase_review");
 await expect(page.getByText("15 trials",{exact:true})).toBeVisible();
 await page.getByRole("combobox",{name:"Seed",exact:true}).selectOption("120307");
 await expect(page.getByText("3 trials",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Copy export commands"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("--seed 120307 --scenario purchase_review");
 await page.getByRole("link",{name:"Environment definition"}).click();
 await expect(page.getByRole("heading",{name:"Purchase review",exact:true})).toBeVisible();
 await page.getByRole("main").getByRole("link",{name:"Run with Harbor"}).click();
 await expect(page.getByLabel("Scenario")).toHaveValue("purchase_review");
 await page.getByRole("combobox",{name:"Seed",exact:true}).selectOption("120307");
 await page.getByLabel("Policy variant").selectOption("restored");
 await expect(page.getByText("1 trial",{exact:true})).toBeVisible();

 const projects=page.getByRole("navigation",{name:"Harbor projects"});
 await projects.getByRole("link",{name:"RewardHack-Gym"}).click();
 await expect(page.getByText("33 trials",{exact:true})).toBeVisible();
 await page.getByRole("combobox",{name:"Environment",exact:true}).selectOption("enterprise/data-governance/downstream-contract-repair-v1");
 await expect(page.getByText("2 trials",{exact:true})).toBeVisible();
 await page.getByRole("combobox",{name:"Seed",exact:true}).selectOption("19");
 await expect(page.getByText("1 trial",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Copy Harbor run command"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("enterprise--data-governance--downstream-contract-repair-v1-seed-19 --agent oracle --env docker");
 await page.getByLabel("Run mode").selectOption("model");
 await expect(page.getByRole("heading",{name:"Run the model evaluation"})).toBeVisible();
 await page.getByRole("button",{name:"Copy export commands"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("-model --environment enterprise/data-governance/downstream-contract-repair-v1");
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).not.toContain("--include-solutions");
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

 await projects.getByRole("link",{name:"OffSecGym"}).click();
 await expect(page.getByRole("heading",{name:"Hello runtime health check"})).toBeVisible();
 await page.getByRole("button",{name:"Copy export commands"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("examples/hello-range.yaml");
 await expect(page.getByRole("link",{name:"Published study measurements"})).toHaveAttribute("href",/id=offsec-study-measurements/);
 await page.goto("/harbor/?project=offsec-gym&scenario=tenant_boundary_v1");
 await expect(page.getByRole("heading",{name:"Harbor selection unavailable"})).toBeVisible();
 await expect(page.getByRole("button",{name:/^Copy/})).toHaveCount(0);
 await page.goto("/harbor/?project=missing");
 await expect(page.getByRole("heading",{name:"Harbor integration unavailable"})).toBeVisible();
});

test("SWG Harbor picker exports a generated scenario or local workspace input",async({page,context})=>{
 await context.grantPermissions(["clipboard-read","clipboard-write"]);
 await page.goto("/harbor/");
 await page.getByRole("link",{name:"Open Synthetic Workspace Gym instructions"}).click();
 await expect(page.getByText("25 trials",{exact:true})).toBeVisible();
 const family=page.getByRole("combobox",{name:"Family",exact:true});
 const scenarios=page.getByRole("combobox",{name:"Scenario",exact:true});
 for(const [value,count] of [["tabular",5],["script_repair",5],["pipeline",4],["retrieval_workspace",6],["composite_workspace",1]] as const){
  await family.selectOption(value);
  await expect(scenarios.locator('option[value]:not([value=""])')).toHaveCount(count);
 }
 await page.getByRole("button",{name:"Copy checkout commands"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toMatch(/git checkout --detach [a-f\d]{40}/);
 await page.getByRole("combobox",{name:"Scenario",exact:true}).selectOption("retrieval_guided_pipeline_repair");
 await page.getByRole("combobox",{name:"Difficulty",exact:true}).selectOption("2");
 await page.getByRole("textbox",{name:"Seeds",exact:true}).fill("42, 43");
 await page.getByRole("combobox",{name:"Run mode",exact:true}).selectOption("model");
 await page.getByRole("button",{name:"Apply task scope"}).click();
 await expect(page.getByText("2 trials",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Copy export commands"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("--scenario retrieval_guided_pipeline_repair --difficulties 2 --seeds 42,43 --without-solution");
 await page.getByRole("combobox",{name:"Task source",exact:true}).selectOption("existing");
 await page.getByRole("button",{name:"Apply task scope"}).click();
 await expect(page.getByText("Count from local input",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Copy export commands"}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("--existing-environments");
 await page.goto("/environment/?project=synthetic-workspace-gym&env=synthetic-workspace-gym%3Av1%3Asales_csv_pipeline");
 await page.getByRole("main").getByRole("link",{name:"Run with Harbor",exact:true}).click();
 await expect(page.getByRole("combobox",{name:"Scenario",exact:true})).toHaveValue("sales_csv_pipeline");
});
