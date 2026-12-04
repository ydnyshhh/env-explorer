import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

const pagesOrigin=/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.pages\.dev$/;
const supabaseOrigin=/^https:\/\/[a-z0-9-]+\.supabase\.co$/;
const publishableKey=/^sb_publishable_[A-Za-z0-9_-]{16,}$/;
const usage="Use --origin https://PROJECT.pages.dev --supabase-origin https://REF.supabase.co --revision SHA [--public] and the NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY environment variable.";
const routes=["/","/share/review/","/login/","/auth/callback/","/methodology/","/capabilities/","/quality/","/reviewer-kits/","/reproduce/","/harbor/",
 "/projects/policy-shift/","/projects/rewardhack-gym/","/projects/synthetic-workspace-gym/","/projects/offsec-gym/","/environment/","/internals/",
 "/samples/","/datasets/","/dataset/","/experiments/","/experiment/","/runs/","/run/","/compare/","/task/","/case-studies/"];
const missingRoute="/__explorer_hosted_smoke_missing__/";
const shellChunk=/<script[^>]*\ssrc="(\/_next\/static\/chunks\/[a-zA-Z0-9_.-]+-[a-f0-9]{16}\.js)"/;

export function parseSmokeConfig(args,env){
 let values;
 try{
  ({values}=parseArgs({args,options:{origin:{type:"string"},"supabase-origin":{type:"string"},revision:{type:"string"},public:{type:"boolean"}}}));
 }catch{throw new Error(usage);}
 const {origin,revision,"supabase-origin":api}=values;
 const key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!pagesOrigin.test(origin??"")||!supabaseOrigin.test(api??"")||!/^[a-f0-9]{40}$/.test(revision??"")||!publishableKey.test(key??"")){
  throw new Error(usage);
 }
 return {origin,api,revision,key,publicAccess:values.public===true};
}

function verifyHeaders(headers,api){
 const problems=[];
 for(const [name,value] of [["x-content-type-options","nosniff"],["x-frame-options","deny"],["referrer-policy","same-origin"],
  ["permissions-policy","camera=(),microphone=(),geolocation=()"]]){
  const actual=headers.get(name)?.toLowerCase().replace(/,\s+/g,",");
  if(actual!==value)problems.push(`unexpected ${name}`);
 }
 const reportOnly=headers.get("content-security-policy-report-only"), enforced=headers.get("content-security-policy");
 const csp=enforced?(reportOnly?"enforced-and-report-only":"enforced"):(reportOnly?"report-only":"missing");
 if(csp==="missing")problems.push("missing Content-Security-Policy");
 for(const policy of [reportOnly,enforced].filter(Boolean)){
  const directives=policy.split(";").map(part=>part.trim().replace(/\s+/g," "));
  if(!["default-src 'none'","frame-ancestors 'none'","object-src 'none'",`connect-src 'self' ${api}`].every(value=>directives.includes(value))||
    directives.filter(value=>value.startsWith("connect-src ")).length!==1||policy.includes("'unsafe-eval'")){
   problems.push("unexpected Content-Security-Policy directives");
  }
 }
 return {problems,csp};
}

export async function runHostedSmoke({origin,api,revision,key,publicAccess=false},request=fetch){
 async function fetchBounded(path,{base=origin,method="GET",headers}={}){
  return request(new URL(path,base),{method,headers,redirect:"manual",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(10_000)});
 }
 async function probe(name,operation){
  try{
   const result=await operation();
   return {name,passed:result.problems.length===0,...result};
  }catch{return {name,passed:false,problems:["request or response read failed"]};}
 }
 let asset;
 async function route(path,expectedStatus){
  const res=await fetchBounded(path);
  const {problems,csp}=verifyHeaders(res.headers,api);
  if(res.status!==expectedStatus)problems.push("unexpected HTTP status");
  const html=/^text\/html(?:;|$)/i.test(res.headers.get("content-type")??"");
  if(!html)problems.push("expected an HTML response");
  if(path==="/"&&res.ok&&html)asset=shellChunk.exec(await res.text())?.[1];
  else await res.body?.cancel();
  return {status:res.status,csp,problems};
 }

 const probes=[...routes.map(path=>[path,()=>route(path,200)]),["missing static route",()=>route(missingRoute,404)],
  ["slash normalization",async()=>{
   const query="?anatomy=specification";
   const res=await fetchBounded(`/task${query}`);
   let problems=[];
   if(res.status===200){
    problems=verifyHeaders(res.headers,api).problems;
    if(!/^text\/html(?:;|$)/i.test(res.headers.get("content-type")??""))problems.push("expected an HTML response");
   }else{
    const location=res.headers.get("location");
    if(![301,302,307,308].includes(res.status)||!location||new URL(location,origin).href!==origin+`/task/${query}`){
     problems.push("expected the same-origin route with the original query");
    }
   }
   await res.body?.cancel();
   return {status:res.status,problems};
  }],
  ...["collections","research_records"].map(table=>[`anonymous REST ${table}`,async()=>{
   const res=await fetchBounded(`/rest/v1/${table}?select=id&limit=1`,{base:api,headers:{apikey:key,accept:"application/json"}});
   const body=await res.json().catch(()=>null);
   const validRows=res.status===200&&Array.isArray(body);
   const accepted=publicAccess?validRows&&body.length===1&&/^[a-f0-9-]{36}$/.test(body[0]?.id??""):
    validRows&&body.length===0||[401,403].includes(res.status)&&body?.code==="42501";
   return {status:res.status,problems:accepted?[]:[publicAccess?"expected an approved public record":"expected no visible anonymous records"]};
  }])];
 const checks=[];
 for(let i=0;i<probes.length;i+=6){
  checks.push(...await Promise.all(probes.slice(i,i+6).map(([name,operation])=>probe(name,operation))));
 }
 checks.push(await probe("same-origin Next.js shell asset",async()=>{
  if(!asset)return {problems:["the root page supplied no hashed shell script"]};
  const res=await fetchBounded(asset,{method:"HEAD"});
  const {problems,csp}=verifyHeaders(res.headers,api);
  if(res.status!==200||!/^(?:application|text)\/(?:x-)?javascript(?:;|$)/i.test(res.headers.get("content-type")??"")){
   problems.push("expected the referenced JavaScript asset");
  }
  return {status:res.status,csp,problems};
 }));
 return {origin,supabaseOrigin:api,expectedRevision:revision,passed:checks.every(check=>check.passed),checks};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 let config;
 try{config=parseSmokeConfig(process.argv.slice(2),process.env);}
 catch(error){console.error(error.message);process.exitCode=2;}
 if(config){
  const report=await runHostedSmoke(config);
  console.log(JSON.stringify(report,null,2));
  if(!report.passed)process.exitCode=1;
 }
}
