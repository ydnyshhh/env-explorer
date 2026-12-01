import {expect,test} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {resolve} from "node:path";

const routes=[
 ["/","index"],
 ["/projects/policy-shift/?tab=environments","environment catalog"],
 ["/environment/?project=policy-shift&env=policy-shift%3Apolicyshift-v1%3Adepartment_report","environment"],
 ["/internals/?project=policy-shift","internals"],
 ["/samples/?project=synthetic-workspace-gym","samples"],
 ["/dataset/?project=synthetic-workspace-gym&id=swg-splits","dataset"],
 ["/experiment/?project=rewardhack-gym&id=M10.8","study"],
 ["/run/?project=synthetic-workspace-gym&id=missing","run fallback"],
 ["/login/","login"],
 ["/share/review/","reviewer share"],
] as const;

for(const [path,name] of routes){
 test("keyboard and contrast at a 200% zoom-equivalent viewport · "+name,async({page})=>{
  await page.setViewportSize({width:640,height:480});
  await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
  await page.goto(path);
  await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link",{name:"Skip to content"})).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(641);
  const audit=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(audit.violations.map(issue=>({id:issue.id,selectors:issue.nodes.map(node=>node.target)}))).toEqual([]);
 });
}

test("curated research paths open pinned public evidence",async({page})=>{
 await page.goto("/");
 await expect(page.getByText("Public research index",{exact:true})).toBeVisible();
 await expect(page.getByRole("link",{name:"Browse environment catalog"})).toBeVisible();
 await expect(page.getByRole("link",{name:/Compare published range measurements/})).toHaveAttribute("href",/id=offsec-study-measurements/);
 await page.getByRole("link",{name:/Explore the dataset split policy/}).click();
 await expect(page.getByRole("table",{name:"Documented split policy"})).toBeVisible();
});

test("case studies connect the four projects and preserve aggregate scope",async({page})=>{
 await page.goto("/case-studies/");
 await expect(page.getByRole("heading",{name:"Research case studies",exact:true})).toBeVisible();
 const available=page.locator("section").filter({has:page.getByRole("heading",{name:"Available case studies",exact:true})});
 await expect(available.getByRole("link")).toHaveCount(4);
 await available.getByRole("link",{name:/Reading worker and single-agent results/}).click();
 const comparison=page.getByRole("table",{name:"Published recall at overlapping budgets"});
 await expect(comparison.getByRole("row",{name:/120k/})).toContainText("76%");
 await expect(comparison.getByRole("row",{name:/160k/})).toContainText("38%");
 await expect(page.getByRole("link",{name:"M6.4 worker scheduling results"})).toHaveAttribute("href",/m64-confirmatory-results\.md#L63-L73$/);
 await expect(page.getByRole("link",{name:"M6.5 single-agent control results"})).toHaveAttribute("href",/m65-common-bootstrap-control-results\.md#L57$/);
 await expect(page.getByRole("link",{name:"Open recorded replay"})).toHaveCount(0);
});

test("a public catalog case does not advertise an absent recorded example",async({page})=>{
 await page.goto("/case-studies/?project=synthetic-workspace-gym");
 await expect(page.getByRole("heading",{name:"Assembling an artifact pipeline in a generated workspace"})).toBeVisible();
 await expect(page.getByText("The approved pipeline rollout is unavailable in this source.")).toBeVisible();
 await expect(page.getByRole("link",{name:"Open the qualified workspace demonstrations kit"})).toHaveCount(0);
 await expect(page.getByRole("link",{name:"Artifact stitch pipeline environment"})).toBeVisible();
});

for(const width of [390,768,1280,1440]){
 test("version grouping, diagram labels and controls at "+width+"px",async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/internals/?project=policy-shift");
  const inspector=page.getByRole("complementary",{name:"Component inspector"});
  const selector=page.getByLabel("Architecture scope");
  await expect(selector.locator("optgroup[label='Legacy v1']")).toHaveCount(1);
  await expect(selector.locator("optgroup[label='Procedural v2']")).toHaveCount(1);
  const follow=page.getByRole("button",{name:"Follow playback"});
  await expect(follow).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Independent replay",exact:true}).focus();
  await page.keyboard.press("Enter");
  await expect(inspector).toContainText("Independent replay");
  await expect(follow).toHaveAttribute("aria-pressed","false");
  await page.getByRole("button",{name:"Next step"}).click();
  await expect(page.getByText(/Active phase · Step 2/)).toBeVisible();
  await expect(inspector).toContainText("Independent replay");
  await follow.click();
  await expect(inspector).toContainText("Typed action");
  if(width<700){
   await expect(page.getByLabel(/^Architecture diagram\./)).toHaveCount(0);
   await page.getByRole("button",{name:"Diagram view",exact:true}).click();
  }
  await expect(page.getByLabel(/^Architecture diagram\./)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  const labels=await page.locator(".graph-node-label").evaluateAll(nodes=>nodes.map(node=>{
   const style=getComputedStyle(node);
   return [style.fontFamily,style.fontSize,style.fontStretch,style.fontWeight].join("|");
  }));
  expect(new Set(labels).size).toBe(1);
  await expect(page.locator(".graph-canvas [textLength]")).toHaveCount(0);
 });
}

test("keyboard opens the selected synthetic dataset row on mobile",async({page})=>{
 const fixture=process.env.EXPLORER_TEST_REVIEW_METADATA;
 test.skip(!fixture,"Requires the generated synthetic reviewer metadata.");
 await page.setViewportSize({width:390,height:844});
 await page.goto("/methodology/");
 await page.getByLabel("Approved metadata JSON").setInputFiles(resolve(fixture!));
 await expect(page.getByRole("status")).toHaveText(/metadata loaded/i);
 await page.getByRole("button",{name:"Open navigation"}).click();
 await page.getByRole("dialog",{name:"Navigation"}).getByRole("link",{name:"Datasets",exact:true}).click();
 await page.getByRole("link",{name:"Toy dataset",exact:true}).click();
 await page.getByText("Dataset row fields",{exact:true}).click();
 await expect(page.getByText("The dataset’s reference to an accessible task record.")).toBeVisible();
 await page.getByRole("button",{name:"Toy Task 2",exact:true}).focus();
 await page.keyboard.press("Enter");
 const details=page.getByRole("complementary",{name:"Dataset row details"});
 await expect(details).toBeFocused();
 await expect(details.getByRole("heading",{name:"Toy Task 2",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});
