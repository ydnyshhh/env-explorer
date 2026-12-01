import AxeBuilder from "@axe-core/playwright";
import {expect,test} from "@playwright/test";

test("public quality distinguishes provenance and result populations through keyboard inspection",async({page})=>{
 await page.goto("/quality/?project=policy-shift");
 await expect(page.getByRole("heading",{name:"Quality and qualification"})).toBeVisible();
 const matrix=page.getByRole("table",{name:"Quality checks"});
 const scripted=matrix.getByRole("row",{name:/Procedural scripted qualification/});
 await expect(scripted).toContainText("Scripted qualification");
 await expect(scripted).toContainText("120/120");
 const historical=matrix.getByRole("row",{name:/Medium-profile study coverage/});
 await expect(historical).toContainText("Public aggregate");
 await expect(historical).toContainText("24/24");
 const q14=matrix.getByRole("row",{name:/Legacy Q14 manual qualification/});
 await expect(q14).toContainText("Unconfirmed");
 await expect(q14).toContainText("Public methodology");
 const check=scripted.getByRole("link");
 await check.focus();
 await page.keyboard.press("Enter");
 const inspector=page.getByRole("region",{name:"Procedural scripted qualification"});
 await expect(inspector).toBeFocused();
 await expect(inspector).toContainText("120 scripted fixtures across 40 complete worlds");
 await expect(inspector.getByRole("list",{name:"Pinned quality sources"}).getByRole("link")).toHaveAttribute("href",
  /\/policy-shift\/blob\/18fb25bde57e41f65f8f36ac9ed5525d0e192de5\/docs\/milestones\/M17\.0\.md#L67-L71$/);
 await expect(inspector.getByRole("link",{name:"Related study"})).toHaveAttribute("href","/experiment/?project=policy-shift&id=M17.0");
 await page.getByRole("combobox",{name:"Version",exact:true}).selectOption("policyshift-v1");
 await expect(scripted).toHaveCount(0);
 await expect(q14).toBeVisible();
});

test("public dataset quality preserves documented population and bounds exact access",async({page})=>{
 await page.goto("/quality/?project=policy-shift&dataset=policyshift-v1");
 await expect(page.getByRole("heading",{name:"Dataset quality context"})).toBeVisible();
 await expect(page.getByText(/24 tasks in eight matched/)).toBeVisible();
 await expect(page.getByText("Visible accessible records",{exact:true})).toBeVisible();
 await expect(page.getByText("No approved QA report is available for this dataset.",{exact:false})).toBeVisible();
 await expect(page.getByRole("link",{name:"Open reviewer kit"})).toHaveCount(0);
 await page.goto("/quality/?project=policy-shift&dataset=swg-splits");
 await expect(page.getByRole("heading",{name:"Quality scope unavailable"})).toBeVisible();
 await expect(page.getByRole("table",{name:"Quality checks"})).toHaveCount(0);
});

test("mobile quality keeps true zero accessible in the OffSec aggregate inspector",async({page})=>{
 await page.setViewportSize({width:390,height:860});
 await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
 await page.goto("/quality/?project=offsec-gym&kind=public_aggregate&check=offsec-gym%3Apublic%3Aranges-control");
 const viewport=page.getByRole("region",{name:"Scrollable quality checks"});
 await expect(viewport).toBeVisible();
 const inapplicable=viewport.getByRole("row",{name:/M6\.5 comparison eligibility/});
 await expect(inapplicable).toContainText("Not applicable");
 await expect(inapplicable).toContainText("Structurally infeasible at the reported budget");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
 const inspector=page.getByRole("region",{name:"M6.5 patched false findings"});
 await expect(inspector).toContainText("Mean rejected findings per patched run · 0 count");
 await expect(inspector).toContainText("10 patched runs in the reported M6.5 row");
 await expect(inspector.getByRole("link",{name:"Inspect checked task"})).toHaveCount(0);
 const audit=await new AxeBuilder({page}).include('[aria-label="Scrollable quality checks"],[aria-label="M6.5 patched false findings"]')
  .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(audit.violations.map(issue=>issue.id)).toEqual([]);
});
