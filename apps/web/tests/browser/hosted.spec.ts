import {expect,test} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import type {Session} from "@supabase/supabase-js";
import {createHostedShareLink} from "./hosted-fixture";

const api=process.env.EXPLORER_TEST_API_URL??"";
const service=process.env.EXPLORER_TEST_SERVICE_KEY??"";
const anon=process.env.EXPLORER_TEST_PUBLIC_KEY??"";
const pgContainer=process.env.EXPLORER_TEST_PG_CONTAINER??"supabase_db_environment-explorer-local";
const confirmLocal=()=>{if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(api)||!service||!anon)throw new Error("Hosted UI tests require the disposable local keys.");};

test("hosted access, exact download, disconnect and active record revocation",async({browser})=>{
 test.setTimeout(60_000);
 confirmLocal();
 const admin=createClient(api,service,{auth:{persistSession:false,autoRefreshToken:false}});
 async function user(){
  const email=randomUUID()+"@example.invalid",password=randomUUID()+"Ab1!";
  const {data:created,error:newError}=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(newError||!created.user)throw new Error("Disposable user creation failed.");
  const sessionClient=createClient(api,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await sessionClient.auth.signInWithPassword({email,password});
  if(error||!data.session)throw new Error("Disposable user sign-in failed.");
  return {id:created.user.id,session:data.session};
 }
 const permitted=await user(),unassigned=await user();
 const collection=randomUUID();
 const sql=spawnSync("docker",["exec","-i",pgContainer,"psql","-U","postgres","-d","postgres","-q","-v","ON_ERROR_STOP=1"],{
  input:"insert into public.collections(id,slug,name,enabled) values ('"+collection+"','arim-labs','Local browser test',true) on conflict(slug) do update set enabled=true;",encoding:"utf8",
 });
 expect(sql.status,sql.stderr).toBe(0);
 const {error:membership}=await admin.rpc("explorer_membership",{collection_slug:"arim-labs",reviewer_user:permitted.id,enable_reviewer:true,expiry:null});
 expect(membership).toBeNull();
 const revision="c".repeat(40),project="policy-shift",source={path:"README.md",start:1};
 const contents=Buffer.from("Synthetic reviewer attachment\n");
 const sha=(text:Uint8Array|string)=>createHash("sha256").update(text).digest("hex");
 const objectPath="approved/arim-labs/"+sha(project+"/"+revision)+"/"+sha(contents)+".txt";
 const file=await admin.storage.from("research-artifacts").upload(objectPath,contents,{contentType:"application/octet-stream",upsert:false});
 if(file.error)expect(file.error.message).toMatch(/duplicate|already exists/i);
 const body={slug:project,title:"Authorized browser fixture",sha:revision,question:"What can this reviewer read?",method:"Synthetic protocol",limits:"Local smoke test",license:"Test fixture",icon:"ShieldCheck",domain:"Fixture",source};
 const fixtureId=randomUUID();
 const taskId=randomUUID(),taskKey="qa-task-"+taskId,environmentKey="qa-environment-"+taskId;
 const prompt="Revocable formatting instructions";
 const preview="Formatter input text";
 const rows=[
  {id:"78f02183-c3b2-58b7-a771-08fe2db70fc2",key:project,project,revision,kind:"project",classification:"public_documentation",body},
  {id:fixtureId,key:"qa-dataset-"+fixtureId,project,revision,kind:"dataset",classification:"approved_reviewer",
   body:{project,id:"qa-dataset-"+fixtureId,title:"Synthetic browser dataset",source,population:"One fixture attachment",qualification:"Disposable local test",artifactIds:["qa-file-"+fixtureId]}},
  {id:randomUUID(),key:"qa-file-"+fixtureId,project,revision,kind:"artifact",classification:"approved_reviewer",
   body:{project,id:"qa-file-"+fixtureId,title:"Synthetic attachment",source,objectPath,bucket:"research-artifacts",sha256:sha(contents),bytes:contents.length,format:"txt"}},
  {id:randomUUID(),key:environmentKey,project,revision,kind:"environment",classification:"public_documentation",
   body:{project,id:environmentKey,key:environmentKey,title:"Disposable formatting environment",version:"qa-v1",
    track:"Synthetic",family:"Formatting",objective:"Format a text file",io:"Text to text",evaluation:"Compare resulting text",source}},
  {id:taskId,key:taskKey,project,revision,kind:"task",classification:"approved_reviewer",
   body:{project,id:taskKey,title:"Revocable formatting task",environment:environmentKey,source,family:"Formatting",
    version:"qa-v1",seed:null,difficulty:null,split:null,variant:null,qa:"pass",prompt,observation:"Read the input.",
    evaluation:"Compare the words",previews:[{path:"input.txt",text:preview,bytes:Buffer.byteLength(preview)}],artifactIds:[]}},
 ];
 const {error:pub}=await admin.rpc("explorer_publish",{collection_slug:"arim-labs",manifest_digest:sha(fixtureId),manifest_body:{schemaVersion:"1.0",collection:"arim-labs"},payload:rows});
 expect(pub).toBeNull();
 const share=createHostedShareLink(),expiredShare=createHostedShareLink(true);

 const external=await browser.newPage();
 const denied=await browser.newPage(),member=await browser.newPage({acceptDownloads:true});
 const storageKey="sb-"+new URL(api).hostname.split(".")[0]+"-auth-token";
 const inject=async(page:typeof denied,session:Session)=>{
  await page.addInitScript(({key,value})=>{if(!sessionStorage.getItem("loaded-fixture")){localStorage.setItem(key,value);sessionStorage.setItem("loaded-fixture","yes");}},{key:storageKey,value:JSON.stringify(session)});
 };
 await external.goto("/share/review/");
 await expect(external).toHaveURL(/\/login\/\?next=/);
 await expect(external.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
 await expect(external.getByText("GitHub sign-in verifies your identity. The collection owner grants reviewer access separately.")).toBeVisible();
 await expect(external.getByText(body.title)).toHaveCount(0);
 await external.goto("/auth/callback/");
 await expect(external.getByRole("heading",{name:"Sign-in could not be completed"})).toBeVisible();
 await inject(denied,unassigned.session);
 await denied.goto("/share/review/");
 await expect(denied.getByRole("heading",{name:"Access has not been granted"})).toBeVisible();
 const enrollment=denied.getByText("Send your GitHub username to the collection owner so they can verify your identity and grant access.");
 await expect(enrollment).toBeVisible();
 await expect(denied.getByText(body.title)).toHaveCount(0);
 await denied.goto("/login/");
 await expect(enrollment).toBeVisible();
 await expect(denied.getByRole("button",{name:"Continue with GitHub"})).toHaveCount(0);

 await external.goto(expiredShare.path);
 await expect(external.getByRole("heading",{name:"Reviewer link unavailable"})).toBeVisible();
 await expect(external.getByText(body.title)).toHaveCount(0);
 await external.goto(share.path);
 const reviewerPath=external.getByRole("link",{name:"Explore the case studies",exact:true});
 await expect(reviewerPath).toBeVisible();
 await expect(external.getByRole("heading",{name:body.title,exact:true})).toBeVisible();
 await expect(external).toHaveURL(/\/share\/review\/$/);
 await external.reload();
 await expect(reviewerPath).toBeVisible();
 await external.goto("/dataset/?project=policy-shift&id="+rows[1].key);
 await expect(external.getByRole("heading",{name:"Synthetic browser dataset"})).toBeVisible();
 const guestDownload=external.waitForEvent("download");
 await external.getByRole("button",{name:"Download approved file"}).click();
 const guestFile=await (await guestDownload).path();
 expect(guestFile).not.toBeNull();
 expect(await readFile(guestFile!)).toEqual(contents);
 share.revoke();
 await external.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await expect(external.getByRole("heading",{name:"Reviewer link unavailable"})).toBeVisible();
 await expect(external.getByRole("button",{name:"Download approved file"})).toHaveCount(0);
 await external.goto(share.path);
 await expect(external.getByRole("heading",{name:"Reviewer link unavailable"})).toBeVisible();
 await expect(external.getByText(body.title)).toHaveCount(0);

 await inject(member,permitted.session);
 await member.goto("/share/review/");
 await expect(member.getByRole("link",{name:"Explore the case studies",exact:true})).toBeVisible();
 await expect(member.getByRole("heading",{name:body.title,exact:true})).toBeVisible();
 await member.goto("/dataset/?project=policy-shift&id="+rows[1].key);
 await expect(member.getByRole("heading",{name:"Synthetic browser dataset"})).toBeVisible();
 await member.reload();
 const attachmentRequest=(url:URL)=>url.origin===api&&url.pathname.startsWith("/storage/v1/")&&url.pathname.endsWith(objectPath);
 await member.route(attachmentRequest,route=>route.fulfill({
  body:Buffer.alloc(contents.length,65),contentType:"application/octet-stream",
  headers:{"access-control-allow-origin":"*","access-control-allow-headers":"apikey, authorization, x-client-info","access-control-allow-methods":"GET, OPTIONS"},
 }));
 await member.getByRole("button",{name:"Download approved file"}).click();
 await expect(member.getByRole("status")).toHaveText("The file checksum differs from the recorded digest.");
 await member.unroute(attachmentRequest);
 const [attachment]=await Promise.all([member.waitForEvent("download"),member.getByRole("button",{name:"Download approved file"}).click()]);
 expect(attachment.suggestedFilename()).toBe(sha(contents).slice(0,12)+".txt");
 expect(await readFile(await attachment.path())).toEqual(contents);
 await expect(member.getByText("Download verified.")).toBeVisible();

 await member.addInitScript(()=>{
  const root=()=>document.documentElement;
  document.addEventListener("securitypolicyviolation",event=>{
   const node=root();
   if(node&&event.disposition==="report")node.dataset.cspViolation=event.effectiveDirective+" "+event.blockedURI+" "+event.sourceFile;
  });
 });
 const taskResponse=await member.goto("/task/?project=policy-shift&id="+taskKey);
 expect(await taskResponse?.headerValue("content-security-policy-report-only")).toContain("connect-src 'self' "+api);
 await expect(member.getByRole("heading",{name:"Revocable formatting task"})).toBeVisible();
 await expect(member.getByText(prompt,{exact:true})).toBeVisible();
 await member.getByRole("button",{name:"Open searchable editor"}).click();
 await expect(member.getByRole("textbox",{name:"Read-only file preview"})).toBeVisible();
 await expect(member.locator("html")).not.toHaveAttribute("data-csp-violation",/./);
 const membershipRequest=(url:URL)=>url.origin===api&&url.pathname==="/rest/v1/collections";
 await member.route(membershipRequest,route=>route.abort("internetdisconnected"));
 await member.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await expect(member.getByRole("alert").filter({hasText:"Collection access could not be verified"})).toBeVisible();
 await expect(member.getByText(prompt,{exact:true})).toHaveCount(0);
 await expect(member.getByRole("textbox",{name:"Read-only file preview"})).toHaveCount(0);
 await member.unroute(membershipRequest);
 await member.evaluate(()=>window.dispatchEvent(new Event("online")));
 await expect(member.getByRole("heading",{name:"Revocable formatting task"})).toBeVisible();

 const retirement=await admin.rpc("explorer_revoke_record",{collection_slug:"arim-labs",record_uuid:taskId});
 expect(retirement.error).toBeNull();
 const viewer=createClient(api,anon,{auth:{persistSession:false,autoRefreshToken:false},
  global:{headers:{Authorization:"Bearer "+permitted.session.access_token}}});
 const access=await viewer.from("collections").select("id").eq("slug","arim-labs").maybeSingle();
 expect(access.error).toBeNull();
 expect(access.data?.id).toBeTruthy();
 const hidden=await viewer.from("research_records").select("id").eq("id",taskId);
 expect(hidden.error).toBeNull();
 expect(hidden.data).toEqual([]);
 await member.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await expect(member.getByRole("heading",{name:"Task unavailable"})).toBeVisible();
 await expect(member.getByText(prompt,{exact:true})).toHaveCount(0);
 await member.getByRole("button",{name:"Account"}).click();
 await member.getByRole("button",{name:"Sign out"}).click();
 await expect(member.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
 await member.goBack();
 await expect(member.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
 await expect(member.getByText(body.title)).toHaveCount(0);

 const setPublic=(enabled:boolean)=>{
  const scope="(select id from public.collections where slug='arim-labs')";
  const input=enabled?"insert into explorer_private.public_record_grants(collection_id,record_id) "+
   "select collection_id,id from public.research_records where collection_id="+scope+" and id in ("+
   rows.slice(0,3).map(row=>"'"+row.id+"'").join(",")+
   ") and approved and revoked_at is null; update public.collections set public_browse=true where id="+scope+";":
   "update public.collections set public_browse=false where id="+scope+";";
  const result=spawnSync("docker",["exec","-i",pgContainer,"psql","-U","postgres","-d","postgres","-q","-v","ON_ERROR_STOP=1"],
   {input,encoding:"utf8"});
  expect(result.status,result.stderr).toBe(0);
 };
 const publicPage=await browser.newPage({acceptDownloads:true});
 setPublic(true);
 try{
  const authRequests:string[]=[];
  publicPage.on("request",request=>{const route=new URL(request.url());if(route.pathname.startsWith("/auth/v1/"))authRequests.push(route.pathname);});
  await publicPage.goto("/");
  await expect(publicPage.getByRole("heading",{name:"Environment Explorer",exact:true})).toBeVisible();
  await expect(publicPage.getByRole("link",{name:"Reviewer collection",exact:true})).toHaveCount(0);
  await expect(publicPage.getByRole("button",{name:"Access",exact:true})).toHaveCount(0);
  await publicPage.goto("/login/");
  await publicPage.waitForURL(url=>url.pathname==="/");
  await publicPage.goto("/share/review/");
  await publicPage.waitForURL(url=>url.pathname==="/");
  await publicPage.goto("/dataset/?project=policy-shift&id="+rows[1].key);
  await expect(publicPage.getByRole("heading",{name:"Synthetic browser dataset",exact:true})).toBeVisible();
  const [publicFile]=await Promise.all([publicPage.waitForEvent("download"),publicPage.getByRole("button",{name:"Download approved file"}).click()]);
  expect(await readFile(await publicFile.path())).toEqual(contents);
  expect(authRequests).toEqual([]);
 }finally{
  setPublic(false);
  await publicPage.close();
 }
 await external.close();await denied.close();await member.close();
});
