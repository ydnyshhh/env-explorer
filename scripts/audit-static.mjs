import {createHash} from "node:crypto";
import {readdir,readFile,realpath,writeFile} from "node:fs/promises";
import {dirname,isAbsolute,join,relative,resolve,sep} from "node:path";

const routes=["","auth/callback","capabilities","case-studies","compare","dataset","datasets","environment","experiment","experiments","internals",
 "harbor","login","methodology","quality","reproduce","reviewer-kits","projects/offsec-gym","projects/policy-shift","projects/rewardhack-gym",
 "projects/synthetic-workspace-gym","projects/agentsafety-gym","run","runs","samples","share/review","task"];
const required=new Set(["404.html","404/index.html","_headers",...routes.flatMap(route=>
 ["html","txt"].map(ext=>(route?route+"/":"")+"index."+ext))]);
const nextAsset=/^_next\/static\/(?:chunks\/(?:[\w\[\]-]+\/)*[\w.-]+[-.][a-f0-9]{16}\.js|css\/[a-f0-9]{16}\.css|media\/[a-f0-9]{16}[\w.-]*\.woff2|[\w-]+\/(?:_buildManifest|_ssgManifest)\.js)$/;
const privateMarkers=[
 /sb_secret_[A-Za-z0-9_-]{16,}/i,/-----BEGIN [A-Z ]*PRIVATE KEY-----/,
 /gh[pousr]_[A-Za-z0-9_]{16,}/,/AKIA[A-Z0-9]{16}/,/eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{16,}/,
 /dashboard\/public\/data-v2|reviewer_only\/|\.local[\\/]sources[\\/]/i,
 /fixture-001|synthetic local test fixture|toy-snapshot-a|qa-dataset-[a-f0-9]{8}|synthetic reviewer attachment/i,
 /toy-summary-run|unapproved-anatomy-preview/i,
 /review-kit-v1-format-demo|review-qa-v1-format-check|synthetic formatting kit/i,
 /tabular-d2-s5-77c6c9cb|swg\.validation\.retrieval_workspace\.migration_plan_bundle\.d3\.s84|research-evidence\.json|prime-exports[\\/]|research-traces[\\/]|prime-hosted-116/i,
];
const localOnly=/\/__local\/(?:evidence|trace)\b|18fb25bde57e41f65f8f36ac9ed5525d0e192de5|118 attempts, 62 valid submissions|base_in_distribution|workspace split policy|TC-ANALYTICS-042/i;
const hostedOrigin=/^https:\/\/[a-z0-9-]+\.supabase\.co$/;
const loopbackOrigin=/^http:\/\/(?:127\.0\.0\.1|localhost):[0-9]+$/;
const browserKey=/sb_publishable_[A-Za-z0-9_-]{16,}/g;

const args=process.argv.slice(2);
const hosted=args.includes("--hosted");
const integration=args.includes("--integration");
const inventoryAt=args.indexOf("--inventory");
if(integration&&!hosted)throw new Error("--integration also requires --hosted.");
if(inventoryAt!==-1&&(!args[inventoryAt+1]||args[inventoryAt+1].startsWith("--")))throw new Error("--inventory requires an output path.");
const paths=args.filter((arg,i)=>!(inventoryAt!==-1&&(i===inventoryAt||i===inventoryAt+1))&&
 arg!=="--hosted"&&arg!=="--integration");
if(paths.length>1||paths[0]?.startsWith("--"))throw new Error("Expected an optional artifact root, --hosted, --integration and --inventory <path>.");
const root=await realpath(resolve(paths[0]??"apps/web/out"));
const mode=integration?"integration":hosted?"hosted":"local";
const inventory=[];
const violations=[];
const keys=new Set();
const scripts=[];
const references=new Map();
let bytes=0,largest=0,apiOrigin;

async function walk(dir,prefix=""){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  const name=prefix+entry.name;
  if(entry.isDirectory()){await walk(path,name+"/");continue;}
  if(!entry.isFile()){violations.push({path:name,reason:"not a regular file"});continue;}
  if(!required.has(name)&&!nextAsset.test(name))violations.push({path:name,reason:"path outside artifact inventory"});
  const raw=await readFile(path);
  bytes+=raw.length;largest=Math.max(largest,raw.length);
  inventory.push({path:name,bytes:raw.length,sha256:createHash("sha256").update(raw).digest("hex")});
  const contents=raw.toString("latin1");
  if(privateMarkers.some(marker=>marker.test(contents))||(hosted&&localOnly.test(contents))){
   violations.push({path:name,reason:"restricted content marker"});
  }
  for(const key of contents.match(browserKey)??[])keys.add(key);
  if(name.endsWith(".js"))scripts.push(contents);
  if(name.endsWith(".woff2")&&raw.subarray(0,4).toString()!=="wOF2"){
   violations.push({path:name,reason:"invalid font signature"});
  }
  if(name.endsWith(".html")){
   references.set(name,[...contents.matchAll(/(?:src|href)="\/(_next\/static\/[^"]+)"/g)].map(([,value])=>decodeURIComponent(value)));
  }
  if(name==="_headers"){
   for(const header of ["X-Content-Type-Options: nosniff","Referrer-Policy: same-origin","X-Frame-Options: DENY","Permissions-Policy: camera=(), microphone=(), geolocation=()"]){
    if(!contents.includes(header))violations.push({path:name,reason:"missing baseline response header"});
   }
   const policy=contents.split(/\r?\n/).find(line=>line.trimStart().startsWith("Content-Security-Policy-Report-Only: "));
   apiOrigin=policy?.match(/; connect-src 'self' (\S+)$/)?.[1];
   if(hosted&&(!apiOrigin||!(integration?loopbackOrigin:hostedOrigin).test(apiOrigin)||
    !policy.includes("default-src 'none'")||!policy.includes("frame-ancestors 'none'")||
    !policy.includes("object-src 'none'")||policy.includes("'unsafe-eval'"))){
    violations.push({path:name,reason:"missing or invalid hosted CSP candidate"});
   }
  }
 }
}
await walk(root);
inventory.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const names=new Set(inventory.map(asset=>asset.path));
for(const path of required)if(!names.has(path))violations.push({path,reason:"required artifact missing"});
for(const [path,assets] of references){
 if(assets.some(asset=>!names.has(asset)))violations.push({path,reason:"missing referenced asset"});
}
if((hosted&&(keys.size!==1||!apiOrigin||!scripts.some(script=>script.includes(apiOrigin))))||(!hosted&&keys.size)){
 violations.push({path:"_next/static",reason:"unexpected browser configuration"});
}
if(inventory.length>20_000||largest>25*1024*1024)violations.push({path:".",reason:"Pages file limit exceeded"});
const result={mode,files:inventory.length,bytes,largest,violations};
const report=JSON.stringify(result,null,2);
if(violations.length){console.error(report);process.exitCode=1;}
else{
 if(inventoryAt!==-1){
  const destination=resolve(args[inventoryAt+1]);
  const parent=await realpath(dirname(destination));
  const location=relative(root,parent);
  if(!isAbsolute(location)&&location!==".."&&!location.startsWith(".."+sep))throw new Error("Keep the audit inventory outside the deployable artifact.");
  await writeFile(destination,JSON.stringify({...result,inventory},null,2)+"\n",{flag:"wx"});
 }
 console.log(report);
}
