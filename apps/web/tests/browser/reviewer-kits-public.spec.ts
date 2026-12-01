import {expect,test} from "@playwright/test";
import {resolve} from "node:path";

const kitPath="/reviewer-kits/?project=synthetic-workspace-gym&dataset=toy-dataset&kit=format-demo";

test("public documentation cannot expose private kit indexes or downloads",async({page})=>{
 await page.goto("/reviewer-kits/");
 await expect(page.getByRole("heading",{name:"Reviewer sample kits"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Not available in this collection"})).toBeVisible();
 await page.goto(kitPath);
 await expect(page.getByRole("heading",{name:"Not available in this collection"})).toBeVisible();
 await expect(page.getByText("Synthetic formatting kit")).toHaveCount(0);
 await expect(page.getByRole("button",{name:/Download/})).toHaveCount(0);
});

test("approved offline metadata exposes the index reference with no file readback",async({page,baseURL})=>{
 const metadata=process.env.EXPLORER_TEST_REVIEW_METADATA;
 test.skip(!metadata,"Use the prepared synthetic offline metadata fixture.");
 const origin=new URL(baseURL!).origin;
 await page.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.goto("/methodology/");
 await page.getByLabel("Approved metadata JSON").setInputFiles(resolve(metadata!));
 await expect(page.getByText("Approved metadata loaded for this session.")).toBeVisible();
 await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Sample kits",exact:true}).click();
 await page.getByRole("link",{name:/Synthetic formatting kit/}).click();
 await expect(page.getByRole("heading",{name:"Synthetic formatting kit"})).toBeVisible();
 await expect(page.getByText(/offline metadata contains the approved index reference/)).toBeVisible();
 await expect(page.getByRole("button",{name:/Download/})).toHaveCount(0);
});
