import {expect,test} from "@playwright/test";
import {prepareHostedFixture} from "./hosted-fixture";

const directory=process.env.EXPLORER_TEST_TRACE_FIXTURE;
const capabilityPath="/capabilities/?capability=independent_verification&project=synthetic-workspace-gym";

test("hosted capability links retain sign-in scope and honor current collection grants",async({page,browser,baseURL})=>{
 test.setTimeout(45_000);
 if(!directory||!baseURL)throw new Error("Generate the synthetic reviewer release and set the disposable preview.");
 const origin=new URL(baseURL).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 const {api,admin,createReviewer}=await prepareHostedFixture(directory);
 const member=await createReviewer(),unassigned=await createReviewer(false);
 const other=await browser.newPage({baseURL});
 try{
  for(const target of [page,other])await target.route("**/*",route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  await page.goto(capabilityPath);
  await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe(capabilityPath);
  await expect(page.getByRole("table",{name:"Environment capability matrix"})).toHaveCount(0);

  await unassigned.inject(other);
  await other.goto(capabilityPath);
  await expect(other.getByRole("heading",{name:"Access has not been granted"})).toBeVisible();
  await expect(other.getByRole("table",{name:"Environment capability matrix"})).toHaveCount(0);

  await member.inject(page);
  await page.goto(capabilityPath);
  const matrix=page.getByRole("table",{name:"Environment capability matrix"});
  await expect(matrix.getByRole("columnheader",{name:"Synthetic Workspace Gym",exact:true})).toBeVisible();
  await expect(matrix.getByRole("columnheader",{name:"RewardHack-Gym",exact:true})).toBeVisible();
  await expect(matrix.getByRole("columnheader",{name:"OffSecGym",exact:true})).toHaveCount(0);
  const nav=page.getByRole("navigation",{name:"Main navigation"});
  await expect(nav.getByRole("link",{name:"Synthetic Workspace Gym",exact:true})).toBeVisible();
  await expect(nav.getByRole("link",{name:"OffSecGym",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Search workspace"}).click();
  await expect(page.getByRole("option",{name:/OffSecGym/})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading",{name:"Independent verification · Synthetic Workspace Gym"})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading",{name:"Independent verification · Synthetic Workspace Gym"})).toBeVisible();

  await page.goto("/capabilities/?capability=independent_verification&project=offsec-gym");
  await expect(matrix).toBeVisible();
  await expect(page.getByRole("heading",{name:"Independent verification · OffSecGym"})).toHaveCount(0);
  await page.goto(capabilityPath);
  await expect(matrix).toBeVisible();
  const {error}=await admin.rpc("explorer_membership",{
   collection_slug:"arim-labs",reviewer_user:member.id,enable_reviewer:false,expiry:null,
  });
  expect(error).toBeNull();
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("heading",{name:"Access has not been granted"})).toBeVisible();
  await expect(matrix).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Independent verification · Synthetic Workspace Gym"})).toHaveCount(0);

  await page.getByRole("button",{name:"Account"}).click();
  await page.getByRole("button",{name:"Sign out"}).click();
  await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  await expect(matrix).toHaveCount(0);
 }finally{
  await other.close();
  await admin.auth.admin.deleteUser(member.id);
  await admin.auth.admin.deleteUser(unassigned.id);
 }
});
