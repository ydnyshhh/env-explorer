import {expect,type Page} from "@playwright/test";

export const tracePath="/run/?project=synthetic-workspace-gym&id=toy-run-1&event=78";

export async function assertTraceScenario(page:Page){
 await expect(page.getByRole("heading",{name:"Toy Run 1",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Recorded trace replay"})).toBeVisible();
 await expect(page.getByText("Selected event details",{exact:true})).toBeVisible();
 await expect(page.locator(".trace-payload")).toContainText("Heading A, Heading B");
 await page.getByRole("button",{name:"View matching tool call"}).click();
 await expect(page).toHaveURL(/event=72/);
 await expect(page.locator(".trace-payload")).toContainText("toy-report");
 await expect(page.getByText("1–25 of 60 records")).toBeVisible();
 await page.getByRole("button",{name:"Next event",exact:true}).click();
 await expect(page).toHaveURL(/event=75/);
 await expect(page.getByText("26–50 of 60 records")).toBeVisible();
 await page.getByRole("button",{name:"Previous event",exact:true}).click();
 await expect(page).toHaveURL(/event=72/);
 await page.getByRole("button",{name:"View recorded result",exact:true}).click();
 await expect(page).toHaveURL(/event=78/);
 await expect(page.locator(".trace-payload")).toContainText("Heading A, Heading B");
}
