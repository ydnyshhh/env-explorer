import {expect,test} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import type {Session} from "@supabase/supabase-js";

const api=process.env.EXPLORER_TEST_API_URL??"";
const service=process.env.EXPLORER_TEST_SERVICE_KEY??"";
const anon=process.env.EXPLORER_TEST_PUBLIC_KEY??"";
const confirmLocal=()=>{if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(api)||!service||!anon)throw new Error("Hosted UI tests require the disposable local keys.");};

test("anonymous and unassigned access, reviewer download, refresh, sign-out and callback fallback",async({browser})=>{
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
 const sql=spawnSync("docker",["exec","-i","supabase_db_environment-explorer-local","psql","-U","postgres","-d","postgres","-q","-v","ON_ERROR_STOP=1"],{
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
 const rows=[
  {id:"78f02183-c3b2-58b7-a771-08fe2db70fc2",key:project,project,revision,kind:"project",classification:"public_documentation",body},
  {id:fixtureId,key:"qa-dataset-"+fixtureId,project,revision,kind:"dataset",classification:"approved_reviewer",
   body:{project,id:"qa-dataset-"+fixtureId,title:"Synthetic browser dataset",source,population:"One fixture attachment",qualification:"Disposable local test",artifactIds:["qa-file-"+fixtureId]}},
  {id:randomUUID(),key:"qa-file-"+fixtureId,project,revision,kind:"artifact",classification:"approved_reviewer",
   body:{project,id:"qa-file-"+fixtureId,title:"Synthetic attachment",source,objectPath,bucket:"research-artifacts",sha256:sha(contents),bytes:contents.length,format:"txt"}},
 ];
 const {error:pub}=await admin.rpc("explorer_publish",{collection_slug:"arim-labs",manifest_digest:sha(fixtureId),manifest_body:{schemaVersion:"1.0",collection:"arim-labs"},payload:rows});
 expect(pub).toBeNull();

 const external=await browser.newPage();
 const denied=await browser.newPage(),member=await browser.newPage({acceptDownloads:true});
 const storageKey="sb-"+new URL(api).hostname.split(".")[0]+"-auth-token";
 const inject=async(page:typeof denied,session:Session)=>{
  await page.addInitScript(({key,value})=>{if(!sessionStorage.getItem("loaded-fixture")){localStorage.setItem(key,value);sessionStorage.setItem("loaded-fixture","yes");}},{key:storageKey,value:JSON.stringify(session)});
 };
 await external.goto("/share/review/");
 await expect(external).toHaveURL(/\/login\/\?next=/);
 await expect(external.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
 await expect(external.getByText(body.title)).toHaveCount(0);
 await external.goto("/auth/callback/");
 await expect(external.getByRole("heading",{name:"Sign-in could not be completed"})).toBeVisible();
 await inject(denied,unassigned.session);
 await denied.goto("/share/review/");
 await expect(denied.getByRole("heading",{name:"Access has not been granted"})).toBeVisible();
 await expect(denied.getByText(body.title)).toHaveCount(0);
 await inject(member,permitted.session);
 await member.goto("/share/review/");
 await expect(member.getByRole("link",{name:body.title,exact:true})).toBeVisible();
 await member.goto("/dataset/?project=policy-shift&id="+rows[1].key);
 await expect(member.getByRole("heading",{name:"Synthetic browser dataset"})).toBeVisible();
 await member.reload();
 const [attachment]=await Promise.all([member.waitForEvent("download"),member.getByRole("button",{name:"Download approved file"}).click()]);
 expect(attachment.suggestedFilename()).toBe(sha(contents).slice(0,12)+".txt");
 await expect(member.getByText("Download verified.")).toBeVisible();
 await member.getByRole("button",{name:"Account"}).click();
 await member.getByRole("button",{name:"Sign out"}).click();
 await expect(member.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
 await member.goBack();
 await expect(member.getByRole("heading",{name:"Reviewer sign-in"})).toBeVisible();
 await expect(member.getByText(body.title)).toHaveCount(0);
 await external.close();await denied.close();await member.close();
});
