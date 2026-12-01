import {expect,test} from "@playwright/test";
import {prepareHostedFixture} from "./hosted-fixture";
import {assertTraceScenario,tracePath} from "./trace-scenarios";

const directory=process.env.EXPLORER_TEST_TRACE_FIXTURE;
test.skip(!directory,"Generate and select the synthetic trace fixture.");

test("disposable hosted trace matches local details and clears on sign-out and active revocation",async({page,baseURL})=>{
 test.setTimeout(45_000);
 const {api,admin,file,createReviewer}=await prepareHostedFixture(directory!);
 const origin=new URL(baseURL!).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 await page.route("**/*",route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
 const reviewer=await createReviewer();
 try{
  await reviewer.inject(page);
  await page.goto(tracePath);
  await assertTraceScenario(page);

  let resume:()=>void=()=>{};
  const delayed=new Promise<void>(resolve=>{resume=resolve;});
  const storageRequest=(url:URL)=>url.origin===api&&url.pathname.startsWith("/storage/v1/");
  await page.route(storageRequest,
   async route=>{await delayed;await route.continue().catch(()=>{});});
  const pending=page.waitForRequest(request=>request.url().includes("/storage/v1/")&&request.method()==="GET");
  await page.reload();
  await pending;
  try{
   await page.getByRole("button",{name:"Account"}).click();
   await page.getByRole("button",{name:"Sign out"}).click();
   await expect(page.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
  }finally{resume();}
  await expect(page.locator(".trace-payload")).toHaveCount(0);
  await expect(page.getByText("Heading A, Heading B")).toHaveCount(0);
  await page.unroute(storageRequest);
  const reconnect=await reviewer.signIn();
  await page.evaluate(({key,value})=>localStorage.setItem(key,value),{
   key:reviewer.key,value:JSON.stringify(reconnect),
  });
  await page.goto(tracePath);
  await assertTraceScenario(page);
  const run=file.payload.find((row:{kind:string;key:string})=>row.kind==="run"&&row.key==="toy-run-1");
  const retirement=await admin.rpc("explorer_revoke_record",{collection_slug:"arim-labs",record_uuid:run.id});
  expect(retirement.error).toBeNull();
  const access=await reviewer.member.from("collections").select("id").eq("slug","arim-labs").maybeSingle();
  expect(access.error).toBeNull();
  expect(access.data?.id).toBeTruthy();
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("heading",{name:"Run unavailable"})).toBeVisible();
  await expect(page.locator(".trace-payload")).toHaveCount(0);
  await expect(page.getByText("Heading A, Heading B")).toHaveCount(0);
 }finally{
  await admin.auth.admin.deleteUser(reviewer.id);
 }
});
