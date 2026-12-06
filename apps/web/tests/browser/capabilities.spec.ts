import AxeBuilder from "@axe-core/playwright";
import {expect,test} from "@playwright/test";

const route="/capabilities/";
const policyPin="18fb25bde57e41f65f8f36ac9ed5525d0e192de5";
const legacyKey="policy-shift:policyshift-v1:department_report";
const columns=["Capability","PolicyShift","RewardHack-Gym","Synthetic Workspace Gym","OffSecGym","AgentSafety-Gym"];

test("compares all accessible projects and restores pinned evidence through navigation",async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 await page.emulateMedia({colorScheme:"light"});
 await page.goto(route);
 await expect(page.getByRole("heading",{name:"Environment capabilities"})).toBeVisible();
 await expect(page.getByText("Public catalog",{exact:true})).toBeVisible();
 const matrix=page.getByRole("table",{name:"Environment capability matrix"});
 await expect(matrix.getByRole("columnheader")).toHaveText(columns);
 await expect(matrix.locator('th[scope="row"]')).toHaveText([
  "Multi-turn tool use","Stateful execution","Dynamic constraints","Long-horizon task support",
  "Procedural generation","Reward integrity research","Independent verification","Artifact generation","Counterfactual branching",
 ]);
 await matrix.screenshot({path:testInfo.outputPath("capability-matrix-desktop-light.png")});
 const cell=matrix.getByRole("button",{name:/^Dynamic constraints · PolicyShift · /});
 await cell.focus();
 await page.keyboard.press("Enter");
 await expect(cell).toHaveAttribute("aria-pressed","true");
 const evidence=page.getByRole("region",{name:"Dynamic constraints · PolicyShift"});
 await expect(evidence).toBeFocused();
 await expect(evidence.getByText("Implementation scope")).toBeVisible();
 await expect(evidence.getByText("Limitations")).toBeVisible();
 const citations=evidence.getByRole("list",{name:"Pinned source references"}).getByRole("link");
 expect(await citations.count()).toBeGreaterThan(0);
 for(const link of await citations.all())await expect(link).toHaveAttribute("href",new RegExp("^https://github.com/ydnyshhh/policy-shift/blob/"+policyPin+"/.+#L[1-9]\\d*(?:-L[1-9]\\d*)?$"));
 await expect(evidence.getByRole("link",{name:"Project overview"})).toHaveAttribute("href","/projects/policy-shift/");
 await evidence.screenshot({path:testInfo.outputPath("capability-pinned-evidence.png")});
 await matrix.getByRole("button",{name:/^Dynamic constraints · Synthetic Workspace Gym · /}).click();
 await expect(page.getByRole("heading",{name:"Dynamic constraints · Synthetic Workspace Gym"})).toBeVisible();
 await page.goBack();
 await expect(evidence).toBeVisible();
 await page.goForward();
 await expect(page.getByRole("heading",{name:"Dynamic constraints · Synthetic Workspace Gym"})).toBeVisible();
 await page.goBack();
 await page.reload();
 await expect(evidence).toBeVisible();
 await evidence.getByRole("button",{name:"Close evidence"}).click();
 await expect(evidence).toHaveCount(0);
 await expect(cell).toBeFocused();
 const technical=page.getByRole("table",{name:"Technical characteristics"});
 await expect(technical.getByRole("rowheader")).toHaveText([
  "Runtime","Observation space","Action space","Reward type","State persistence","Difficulty control",
  "Reproducibility","Isolation and trust boundary","Framework integrations",
 ]);
 await technical.locator('summary[aria-label="Source and scope for Runtime · PolicyShift"]').click();
 await expect(technical.getByRole("list",{name:"Pinned source references"}).first().getByRole("link").first()).toHaveAttribute("href",new RegExp(policyPin));
 await technical.screenshot({path:testInfo.outputPath("capability-technical-characteristics.png")});
});

test("filters by group, text, project and two distinct verified classifications",async({page})=>{
 await page.goto(route);
 const matrix=page.getByRole("table",{name:"Environment capability matrix"});
 await expect(matrix.getByRole("columnheader")).toHaveText(columns);
 const cells=await matrix.getByRole("button").evaluateAll(buttons=>buttons.map(button=>
  button.getAttribute("aria-label")!.split(" · "),
 ));
 const outcomes=new Map<string,Set<string>>();
 for(const [label,,outcome] of cells){
  if(!outcomes.has(label))outcomes.set(label,new Set());
  if(outcome!=="Not verified")outcomes.get(label)!.add(outcome);
 }
 const rowLabels=matrix.locator('th[scope="row"]');
 const differences=page.getByRole("checkbox",{name:"Differences only"});
 await differences.click();
 await expect(differences).toBeChecked();
 await expect(rowLabels).toHaveText([...outcomes].filter(([,statuses])=>statuses.size>=2).map(([label])=>label));
 await expect(page.getByText("Rows need two distinct verified classifications.",{exact:false})).toBeVisible();
 await differences.click();
 await expect(differences).not.toBeChecked();
 await page.getByLabel("Capability group").selectOption("Agent interaction");
 await expect(rowLabels).toHaveCount(4);
 const search=page.getByRole("searchbox",{name:"Search capabilities"});
 await search.fill("Dynamic constraints");
 await search.press("Enter");
 await expect(rowLabels).toHaveText(["Dynamic constraints"]);
 await search.fill("No matching capability");
 await search.press("Enter");
 await expect(page.getByRole("heading",{name:"No capabilities match the filters"})).toBeVisible();
 await page.goBack();
 await expect(rowLabels).toHaveText(["Dynamic constraints"]);
 const projectFilters=page.getByRole("group",{name:"Projects to compare"});
 for(const name of columns.slice(2)){
  await projectFilters.getByRole("checkbox",{name,exact:true}).click();
  await expect(matrix.getByRole("columnheader",{name,exact:true})).toHaveCount(0);
 }
 await expect(page.getByRole("checkbox",{name:"Differences only"})).toBeDisabled();
 await expect(page.getByText("Select at least two projects to compare differences.")).toBeVisible();
 await projectFilters.getByRole("checkbox",{name:"PolicyShift",exact:true}).click();
 await expect(page.getByRole("heading",{name:"No projects selected"})).toBeVisible();
 await page.getByRole("button",{name:"Reset filters"}).click();
 await expect(matrix.getByRole("columnheader")).toHaveText(columns);
});

test("exact scenario deep links retain version context and ignore a mismatched environment",async({page})=>{
 const selected=route+"?capability=dynamic_constraints&project=policy-shift";
 await page.goto(selected+"&env="+encodeURIComponent(legacyKey));
 const evidence=page.getByRole("region",{name:"Dynamic constraints · PolicyShift"});
 await expect(evidence.getByLabel("Evidence scope")).toHaveValue(legacyKey);
 await expect(evidence.getByRole("heading",{name:"Department report · Legacy v1"})).toBeVisible();
 await expect(evidence.getByRole("heading",{name:"Project classification"})).toBeVisible();
 const profile=evidence.getByRole("link",{name:"Environment profile"});
 await expect(profile).toHaveAttribute("href","/environment/?project=policy-shift&env="+encodeURIComponent(legacyKey));
 await expect(evidence.getByRole("link",{name:"Browse task samples"})).toHaveCount(0);
 await page.goto(selected+"&env=missing-version");
 await expect(evidence.getByText("The requested environment is unavailable in this source.",{exact:false})).toBeVisible();
 await expect(profile).toHaveCount(0);
});

test("shows distinct verifier and scoring evidence for selected workspace families",async({page})=>{
 const workspace="synthetic-workspace-gym";
 const tabular=workspace+":v1:monthly_segment_report";
 await page.goto(route+"?project="+workspace+"&capability=independent_verification&env="+encodeURIComponent(tabular));
 const evidence=page.getByRole("region",{name:"Independent verification · Synthetic Workspace Gym"});
 await expect(evidence.getByLabel("Evidence scope")).toHaveValue(tabular);
 await expect(evidence.getByText(/parses the generated report/)).toBeVisible();
 await evidence.getByText("Technical details for this environment",{exact:true}).click();
 await expect(evidence.getByText(/partial credit for matching expected rows/)).toBeVisible();

 const pipeline=workspace+":v1:sales_csv_pipeline";
 await evidence.getByLabel("Evidence scope").selectOption(pipeline);
 await expect(page).toHaveURL(/env=synthetic-workspace-gym%3Av1%3Asales_csv_pipeline/);
 await expect(evidence.getByText(/reruns the pipeline to compare output bytes/)).toBeVisible();
 await expect(evidence.getByText(/requires deterministic rerun bytes/)).toBeVisible();
 await expect(evidence.getByRole("link",{name:/evaluators\/pipeline\.py/}).first()).toHaveAttribute("href",/#L232-L251$/);
 await expect(evidence.getByText(/parses the generated report/)).toHaveCount(0);
});

for(const [width,colorScheme] of [[390,"dark"],[640,"dark"],[768,"light"],[1280,"light"],[1440,"dark"]] as const){
 test("keeps classifications keyboard accessible at "+width+"px in "+colorScheme,async({page},testInfo)=>{
  await page.setViewportSize({width,height:850});
  await page.emulateMedia({colorScheme,reducedMotion:"reduce"});
  await page.goto(route);
  await expect(page.locator("html")).toHaveAttribute("data-theme",colorScheme);
  const viewport=page.getByRole("region",{name:"Scrollable capability matrix"});
  const matrix=viewport.getByRole("table");
  const size=await viewport.evaluate(node=>({scroll:node.scrollWidth,width:node.clientWidth}));
  if(width===390){
   expect(size.scroll).toBeGreaterThan(size.width);
   await viewport.screenshot({path:testInfo.outputPath("capability-matrix-mobile-dark.png")});
   await viewport.focus();
   await page.keyboard.press("ArrowRight");
   await expect.poll(()=>viewport.evaluate(node=>node.scrollLeft)).toBeGreaterThan(0);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  const cell=matrix.getByRole("button",{name:/^Independent verification · OffSecGym · /});
  await cell.focus();
  await page.keyboard.press("Space");
  const evidence=page.getByRole("region",{name:"Independent verification · OffSecGym"});
  await expect(evidence).toBeFocused();
  await expect(evidence.getByRole("link",{name:"Browse task samples"})).toHaveCount(0);
  if(width===390)await evidence.screenshot({path:testInfo.outputPath("capability-mobile-evidence-dark.png")});
  if(width===390||width===640){
   const audit=await new AxeBuilder({page}).include("[data-capability-matrix]")
    .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
   expect(audit.violations.map(issue=>({id:issue.id,nodes:issue.nodes.map(node=>node.target)}))).toEqual([]);
  }
 });
}
