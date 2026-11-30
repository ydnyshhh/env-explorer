import {expect,test} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {assertTraceScenario,tracePath} from "./trace-scenarios";

const directory=process.env.EXPLORER_TEST_TRACE_FIXTURE;
const api=process.env.EXPLORER_TEST_API_URL??"";
const service=process.env.EXPLORER_TEST_SERVICE_KEY??"";
const anon=process.env.EXPLORER_TEST_PUBLIC_KEY??"";
test.skip(!directory,"Generate and select the synthetic trace fixture.");

test("disposable hosted trace matches local details and clears on sign-out and active revocation",async({page,baseURL})=>{
 test.setTimeout(45_000);
 if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(api)||!service||!anon)throw new Error("Use the disposable local API and keys.");
 const origin=new URL(baseURL!).origin;
 expect(new URL(origin).hostname).toBe("127.0.0.1");
 await page.route("**/*",route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
 const admin=createClient(api,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const seed=spawnSync("docker",["exec","-i",process.env.EXPLORER_TEST_PG_CONTAINER??"supabase_db_environment-explorer-local",
  "psql","-U","postgres","-d","postgres","-q","-v","ON_ERROR_STOP=1"],{
  input:"insert into public.collections(slug,name,enabled) values ('arim-labs','Synthetic local browser tests',true) on conflict(slug) do update set enabled=true;",
  encoding:"utf8",
 });
 expect(seed.status,seed.stderr).toBe(0);
 const file=JSON.parse(await readFile(resolve(directory!,"hosted-rpc.json"),"utf8"));
 expect(file.collection_slug).toBe("arim-labs");
 expect(file.manifest_body.reviewRelease.snapshotId).toBe("toy-snapshot-a");
 const artifacts=file.payload.filter((row:{kind:string})=>row.kind==="artifact");
 for(const {body} of artifacts){
  const bytes=await readFile(resolve(directory!,"review","blobs",body.sha256+"."+body.format));
  const result=await admin.storage.from("research-artifacts").upload(body.objectPath,bytes,{contentType:"application/octet-stream",upsert:false});
  if(result.error)expect(result.error.message).toMatch(/already exists|duplicate/i);
 }
 const {error:commitError}=await admin.rpc("explorer_publish",file);
 expect(commitError).toBeNull();
 const email=randomUUID()+"@example.invalid",password=randomUUID()+"Ab1!";
 const {data:created,error:userError}=await admin.auth.admin.createUser({email,password,email_confirm:true});
 expect(userError).toBeNull();
 const reviewer=created.user!.id;
 try{
  expect((await admin.rpc("explorer_membership",{collection_slug:"arim-labs",reviewer_user:reviewer,enable_reviewer:true,expiry:null})).error).toBeNull();
  const member=createClient(api,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await member.auth.signInWithPassword({email,password});
  expect(error).toBeNull();
  expect(data.session).not.toBeNull();
  await page.addInitScript(({key,value})=>{
   if(sessionStorage.getItem("synthetic-trace-session"))return;
   localStorage.setItem(key,value);
   sessionStorage.setItem("synthetic-trace-session","1");
  },{key:"sb-"+new URL(api).hostname.split(".")[0]+"-auth-token",value:JSON.stringify(data.session)});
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
  const reconnect=await member.auth.signInWithPassword({email,password});
  expect(reconnect.error).toBeNull();
  await page.evaluate(({key,value})=>localStorage.setItem(key,value),{
   key:"sb-"+new URL(api).hostname.split(".")[0]+"-auth-token",value:JSON.stringify(reconnect.data.session),
  });
  await page.goto(tracePath);
  await assertTraceScenario(page);
  const run=file.payload.find((row:{kind:string;key:string})=>row.kind==="run"&&row.key==="toy-run-1");
  const retirement=await admin.rpc("explorer_revoke_record",{collection_slug:"arim-labs",record_uuid:run.id});
  expect(retirement.error).toBeNull();
  const access=await member.from("collections").select("id").eq("slug","arim-labs").maybeSingle();
  expect(access.error).toBeNull();
  expect(access.data?.id).toBeTruthy();
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("heading",{name:"Run unavailable"})).toBeVisible();
  await expect(page.locator(".trace-payload")).toHaveCount(0);
  await expect(page.getByText("Heading A, Heading B")).toHaveCount(0);
 }finally{
  await admin.auth.admin.deleteUser(reviewer);
 }
});
