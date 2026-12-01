import {createClient} from "@supabase/supabase-js";
import type {Page} from "@playwright/test";
import {spawnSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";

const collection="arim-labs";
const auth={persistSession:false,autoRefreshToken:false};

export async function prepareHostedFixture(directory:string){
 const api=process.env.EXPLORER_TEST_API_URL??"";
 const service=process.env.EXPLORER_TEST_SERVICE_KEY??"";
 const anon=process.env.EXPLORER_TEST_PUBLIC_KEY??"";
 if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(api)||!service||!anon){
  throw new Error("Use the disposable local API and keys.");
 }
 const admin=createClient(api,service,{auth});
 const seed=spawnSync("docker",["exec","-i",process.env.EXPLORER_TEST_PG_CONTAINER??"supabase_db_environment-explorer-local",
  "psql","-U","postgres","-d","postgres","-q","-v","ON_ERROR_STOP=1"],{
  input:"insert into public.collections(slug,name,enabled) values ('arim-labs','Synthetic local browser tests',true) on conflict(slug) do update set enabled=true;",
  encoding:"utf8",
 });
 if(seed.status!==0)throw new Error("Disposable browser collection setup failed. "+seed.stderr);
 const file=JSON.parse(await readFile(resolve(directory,"hosted-rpc.json"),"utf8"));
 if(file.collection_slug!==collection||file.manifest_body.reviewRelease.snapshotId!=="toy-snapshot-a"){
  throw new Error("Expected the synthetic browser release.");
 }
 const artifacts=file.payload.filter((row:{kind:string})=>row.kind==="artifact");
 for(const {body} of artifacts){
  const bytes=await readFile(resolve(directory,"review","blobs",body.sha256+"."+body.format));
  const result=await admin.storage.from("research-artifacts").upload(body.objectPath,bytes,{contentType:"application/octet-stream",upsert:false});
  if(result.error&&!/already exists|duplicate/i.test(result.error.message))throw result.error;
 }
 const {error}=await admin.rpc("explorer_publish",file);
 if(error)throw error;

 async function createReviewer(granted=true){
  const email=randomUUID()+"@example.invalid",password=randomUUID()+"Ab1!";
  const {data:created,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(error||!created.user)throw new Error("Disposable reviewer setup failed.");
  const id=created.user.id;
  const member=createClient(api,anon,{auth});
  const key="sb-"+new URL(api).hostname.split(".")[0]+"-auth-token";
  async function signIn(){
   const {data,error}=await member.auth.signInWithPassword({email,password});
   if(error||!data.session)throw new Error("Disposable reviewer could not sign in.");
   return data.session;
  }
  try{
   if(granted){
    const {error}=await admin.rpc("explorer_membership",{collection_slug:collection,reviewer_user:id,enable_reviewer:true,expiry:null});
    if(error)throw error;
   }
   const session=await signIn();
   async function inject(page:Page){
    await page.addInitScript(({key,value})=>{
     const flag="synthetic-reviewer-session";
     if(sessionStorage.getItem(flag))return;
     localStorage.setItem(key,value);
     sessionStorage.setItem(flag,"1");
    },{key,value:JSON.stringify(session)});
   }
   return {id,session,member,signIn,key,inject};
  }catch(error){
   await admin.auth.admin.deleteUser(id);
   throw error;
  }
 }
 return {api,anon,admin,file,createReviewer};
}
