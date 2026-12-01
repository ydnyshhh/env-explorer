import {expect,test} from "@playwright/test";
import {resolve} from "node:path";
import {assertTraceScenario,tracePath} from "./trace-scenarios";

const directory=process.env.EXPLORER_TEST_TRACE_FIXTURE;
test.skip(!directory,"Generate and select the synthetic trace fixture.");

test("synthetic local trace verifies detail bytes and recovers after checksum failure",async({page,baseURL})=>{
 const origin=new URL(baseURL!).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 await page.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.route("**/__local/evidence",route=>route.fulfill({path:resolve(directory!,"local-evidence.json"),contentType:"application/json"}));
 let draws=0;
 await page.route("**/__local/trace/*",route=>{
  draws++;
  return draws===1?route.fulfill({json:{unexpected:"synthetic mismatch"}}):
   route.fulfill({path:resolve(directory!,"local-trace.json"),contentType:"application/json"});
 });
 await page.goto(tracePath);
 await expect(page.getByRole("alert").filter({hasText:"Unable to load verified event details"})).toBeVisible();
 await expect(page.getByText("Read the report headings.").last()).toBeVisible();
 await expect(page.locator(".trace-payload")).toHaveCount(0);
 await page.getByRole("button",{name:"Retry event details"}).click();
 await assertTraceScenario(page);
 expect(draws).toBe(2);
 await page.goto("/run/?project=synthetic-workspace-gym&id=toy-run-2");
 await expect(page.getByRole("heading",{name:"Run evidence coverage"})).toBeVisible();
 await expect(page.locator(".trace-payload")).toHaveCount(0);
 expect(draws).toBe(2);
});
