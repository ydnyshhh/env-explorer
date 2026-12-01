import assert from "node:assert/strict";
import test from "node:test";
import {parseSmokeConfig,runHostedSmoke} from "./smoke-hosted.mjs";

const origin="https://synthetic-review-stage.pages.dev";
const api="https://synthetic-stage.supabase.co";
const revision="1".repeat(40);
const key="sb_publishable_synthetic_fixture_only";
const args=["--origin",origin,"--supabase-origin",api,"--revision",revision];
const env={NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key};
const config=parseSmokeConfig(args,env);
const script="/_next/static/chunks/main-app-0123456789abcdef.js";
const policy=`default-src 'none'; frame-ancestors 'none'; object-src 'none'; connect-src 'self' ${api}`;
const headers={"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","x-frame-options":"DENY",
 "referrer-policy":"same-origin","permissions-policy":"camera=(), microphone=(), geolocation=()","content-security-policy-report-only":policy};

function simulatedHost(url,options){
 if(url.origin===api)return Response.json({code:"42501"},{status:401});
 if(url.pathname==="/task")return new Response(null,{status:308,headers:{location:"/task/"+url.search}});
 if(url.pathname==="/__explorer_hosted_smoke_missing__/")return new Response("404",{status:404,headers});
 if(url.pathname===script){
  assert.equal(options.method,"HEAD");
  return new Response(null,{headers:{...headers,"content-type":"application/javascript"}});
 }
 return new Response(`<script src="${script}"></script>`,{headers});
}

test("validates exact hosting and API origins before making any request",()=>{
 for(const value of ["http://synthetic-review-stage.pages.dev","https://preview.synthetic-review-stage.pages.dev",
  "https://example.test","https://synthetic-review-stage.pages.dev/extra","https://synthetic-review-stage.pages.dev?fixture=1",
  "https://synthetic-review-stage.pages.dev@elsewhere.test","https://synthetic-review-stage.pages.dev:443"]){
  assert.throws(()=>parseSmokeConfig(["--origin",value,...args.slice(2)],env),/Use --origin/);
 }
 assert.throws(()=>parseSmokeConfig(args.slice(0,3).concat("http://127.0.0.1:54321",...args.slice(4)),env),/Use --origin/);
 assert.throws(()=>parseSmokeConfig(args.slice(0,5).concat("main"),env),/Use --origin/);
 assert.throws(()=>parseSmokeConfig(args,{NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"sb_secret_synthetic_fixture_only"}),/Use --origin/);
 assert.throws(()=>parseSmokeConfig([...args,"--unknown","private-example"],env),error=>!error.message.includes("private-example"));
});

test("checks actual route and asset headers and makes only anonymous same-target reads",async()=>{
 const requests=[];
 const report=await runHostedSmoke(config,(url,options)=>{
  requests.push([url.pathname,url.origin,options.method]);
  assert.equal(options.redirect,"manual");
  assert.equal(options.credentials,"omit");
  if(url.origin===api)assert.deepEqual(options.headers,{apikey:key,accept:"application/json"});
  else assert.equal(options.headers,undefined);
  return simulatedHost(url,options);
 });
 assert.equal(report.passed,true);
 assert.equal(report.expectedRevision,revision);
 assert.ok(report.checks.some(check=>check.name==="/auth/callback/"&&check.csp==="report-only"));
 assert.ok(report.checks.some(check=>check.name==="missing static route"&&check.status===404));
 assert.ok(report.checks.some(check=>check.name==="/reviewer-kits/"&&check.status===200));
 assert.ok(requests.every(([,target,method])=>[origin,api].includes(target)&&["GET","HEAD"].includes(method)));
 assert.ok(!JSON.stringify(report).includes(key));
});

test("fails closed on unexpected headers, exposed rows, invalid API credentials and foreign redirects",async()=>{
 const report=await runHostedSmoke(config,(url,options)=>{
  if(url.pathname==="/task")return new Response(null,{status:308,headers:{location:"https://unexpected.test/secret-marker"}});
  if(url.pathname==="/rest/v1/collections")return Response.json([{id:"secret-marker"}]);
  if(url.pathname==="/rest/v1/research_records")return Response.json({message:"Invalid API key",secret:"secret-marker"},{status:401});
  if(url.pathname==="/quality/")return new Response("secret-marker",{headers:{...headers,"x-frame-options":"ALLOWALL"}});
  if(url.pathname==="/reviewer-kits/")return new Response("secret-marker",{headers:{...headers,"content-security-policy":policy.replace(api,"https://other.test")}});
  return simulatedHost(url,options);
 });
 assert.equal(report.passed,false);
 assert.deepEqual(report.checks.filter(check=>!check.passed).map(check=>check.name),
  ["/quality/","/reviewer-kits/","slash normalization","anonymous REST collections","anonymous REST research_records"]);
 assert.ok(!JSON.stringify(report).includes("secret-marker"));
});

test("public smoke requires visible records while gated smoke accepts an empty RLS result",async()=>{
 const visible=(url,options)=>url.origin===api?Response.json([{id:"01234567-89ab-cdef-0123-456789abcdef"}]):simulatedHost(url,options);
 const empty=(url,options)=>url.origin===api?Response.json([]):simulatedHost(url,options);
 const publicConfig=parseSmokeConfig([...args,"--public"],env);
 assert.equal((await runHostedSmoke(publicConfig,visible)).passed,true);
 assert.equal((await runHostedSmoke(publicConfig,empty)).passed,false);
 assert.equal((await runHostedSmoke(config,empty)).passed,true);
});
