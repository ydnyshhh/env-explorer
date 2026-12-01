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
