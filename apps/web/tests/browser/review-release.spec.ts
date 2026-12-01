import {expect,test} from "@playwright/test";
import {resolve} from "node:path";

test("opens a prepared synthetic dataset and its source receipt",async({page,baseURL},testInfo)=>{
 const file=process.env.EXPLORER_TEST_REVIEW_METADATA;
 if(!file||!baseURL)throw new Error("Set the synthetic reviewer fixture and loopback preview.");
 const origin=new URL(baseURL).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 await page.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const datasetPath="/dataset/?project=synthetic-workspace-gym&id=toy-dataset";
 await page.goto(datasetPath);
 await expect(page.getByRole("heading",{name:"Dataset unavailable"})).toBeVisible();
 if(process.env.EXPLORER_TEST_REVIEW_SCREENSHOTS){
  await page.screenshot({path:testInfo.outputPath("before-fixture-load.png"),fullPage:true,animations:"disabled"});
 }
 await page.goto("/methodology/");
 await page.getByLabel("Approved metadata JSON").setInputFiles(resolve(file));
 await expect(page.getByRole("status")).toHaveText("Approved metadata loaded for this session.");
 await page.getByRole("link",{name:"Datasets",exact:true}).first().click();
 await page.getByRole("link",{name:"Toy dataset",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Toy dataset",exact:true})).toBeVisible();
 await expect(page.getByText("2 offline subset rows")).toBeVisible();
 await expect(page.getByText("Four synthetic tasks.",{exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Source evidence receipt"})).toBeVisible();
 const receipt=page.locator("section.panel").filter({has:page.getByRole("heading",{name:"Source evidence receipt"})});
 await expect(receipt.getByText("toy-snapshot-a",{exact:true})).toBeVisible();
 await expect(page.locator("body")).not.toContainText("local-capture");
 if(process.env.EXPLORER_TEST_REVIEW_SCREENSHOTS){
  await page.screenshot({path:testInfo.outputPath("after-fixture-load.png"),fullPage:true,animations:"disabled"});
 }
 await page.getByRole("button",{name:"Toy Task 1",exact:true}).click();
 await page.getByRole("link",{name:"Open full task"}).click();
 await expect(page.getByRole("heading",{name:"Toy Task 1",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Source evidence receipt"})).toBeVisible();
 await expect(page.getByRole("navigation",{name:"Approved files"}).getByRole("button")).toHaveText("inputs/report.txt");
 await expect(page.getByText("Sample heading",{exact:true})).toBeVisible();
 await expect(page.getByText("inputs/other.txt",{exact:true})).toHaveCount(0);
 const runs=page.locator(".panel").filter({has:page.getByRole("heading",{name:"Related recorded runs"})});
 await expect(runs.getByRole("link").first()).toBeVisible();
 const run=runs.getByRole("link",{name:/Toy Run 1/});
 if(!(await run.isVisible()))await runs.getByRole("button",{name:"Next page"}).click();
 await run.click();
 await expect(page.getByRole("heading",{name:"Toy Run 1",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Source evidence receipt"})).toBeVisible();
});
