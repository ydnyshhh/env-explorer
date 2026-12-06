import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,mkdirSync,readFileSync,realpathSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";

const auditor=fileURLToPath(new URL("./audit-static.mjs",import.meta.url));
const baselineHeaders=fileURLToPath(new URL("../apps/web/public/_headers",import.meta.url));
const routes=["","auth/callback","capabilities","case-studies","compare","dataset","datasets","environment","experiment","experiments","internals",
 "harbor","login","methodology","quality","reproduce","reviewer-kits","projects/offsec-gym","projects/policy-shift","projects/rewardhack-gym",
 "projects/synthetic-workspace-gym","projects/agentsafety-gym","run","runs","samples","share/review","task"];
const asset="_next/static/chunks/app/projects/[slug]/page-0123456789abcdef.js";

function fixture(t,origin){
 const parent=realpathSync(tmpdir());
 const temp=realpathSync(mkdtempSync(join(parent,"explorer-inventory-")));
 if(dirname(temp)!==parent)throw new Error("Unexpected inventory fixture directory");
 const output=join(temp,"out");
 t.after(()=>rmSync(temp,{recursive:true,force:true}));
 function write(path,content){
  const target=join(output,path);
  mkdirSync(dirname(target),{recursive:true});
  writeFileSync(target,content);
 }
 function run(...args){
  return spawnSync(process.execPath,[auditor,output,...args],{encoding:"utf8"});
 }
 const ref='<script src="/'+asset.replace("[slug]","%5Bslug%5D")+'"></script>';
 for(const route of routes){
  write(join(route,"index.html"),ref);
  write(join(route,"index.txt"),"synthetic component data");
 }
 write("404.html","Not found");
 write("404/index.html","Not found");
 let headers=readFileSync(baselineHeaders,"utf8");
 if(origin)headers+="  Content-Security-Policy-Report-Only: default-src 'none'; frame-ancestors 'none'; object-src 'none'; connect-src 'self' "+origin+"\n";
 write("_headers",headers);
 write(asset,origin?JSON.stringify([origin,"sb_publishable_synthetic-fixture-only"]):"// local chunk");
 return {run,write,inventory:join(temp,"inventory.json")};
}

test("static inventory resolves percent-encoded route assets and emits exact hashes outside output",t=>{
 const f=fixture(t);
 const result=f.run("--inventory",f.inventory);
 assert.equal(result.status,0,result.stderr);
 const inventory=JSON.parse(readFileSync(f.inventory,"utf8"));
 assert.deepEqual(inventory.violations,[]);
 assert.match(inventory.inventory.find(entry=>entry.path===asset).sha256,/^[a-f0-9]{64}$/);
});

test("rejects extra artifacts and a restricted credential marker in an otherwise expected chunk",t=>{
 const f=fixture(t);
 f.write("captures/research-evidence.json","{}");
 f.write(asset,"sb_secret_synthetic-fixture-only");
 const result=f.run();
 assert.equal(result.status,1);
 assert.match(result.stderr,/path outside artifact inventory/);
 assert.match(result.stderr,/restricted content marker/);
 assert.doesNotMatch(result.stderr,/sb_secret_/);
});

test("audits the capability route and rejects withheld anatomy content in its payload",t=>{
 const f=fixture(t);
 f.write("capabilities/index.txt","unapproved-anatomy-preview");
 const result=f.run();
 assert.equal(result.status,1);
 assert.match(result.stderr,/capabilities\/index\.txt/);
 assert.match(result.stderr,/restricted content marker/);
 assert.doesNotMatch(result.stderr,/unapproved-anatomy-preview/);
});

test("loopback public configuration qualifies only for an explicit integration audit",t=>{
 const f=fixture(t,"http://127.0.0.1:54381");
 assert.equal(f.run("--hosted").status,1);
 const result=f.run("--hosted","--integration");
 assert.equal(result.status,0,result.stderr);
 assert.doesNotMatch(result.stdout,/sb_publishable_/);
});

test("rejects synthetic private QA and kit references in otherwise allowed route payloads",t=>{
 const f=fixture(t);
 f.write("reviewer-kits/index.txt","review-kit-v1-format-demo");
 f.write("quality/index.txt","review-qa-v1-format-check");
 const result=f.run();
 assert.equal(result.status,1);
 assert.match(result.stderr,/reviewer-kits\/index\.txt/);
 assert.match(result.stderr,/quality\/index\.txt/);
 assert.doesNotMatch(result.stderr,/review-(?:kit-v1-format-demo|qa-v1-format-check)/);
});

test("hosted configuration needs the compiled publishable key and policy origin",t=>{
 const f=fixture(t,"https://fixture.supabase.co");
 assert.equal(f.run("--hosted").status,0);
 f.write(asset,"// missing browser configuration");
 const result=f.run("--hosted");
 assert.equal(result.status,1);
 assert.match(result.stderr,/unexpected browser configuration/);
});

test("rejects loopback research endpoints in a hosted bundle",t=>{
 const origin="https://fixture.supabase.co";
 const f=fixture(t,origin);
 for(const path of ["/__local/evidence","/__local/trace/"]){
  f.write(asset,JSON.stringify([origin,"sb_publishable_synthetic-fixture-only",path]));
  const result=f.run("--hosted");
  assert.equal(result.status,1);
  assert.match(result.stderr,/restricted content marker/);
  assert.doesNotMatch(result.stderr,/__local/);
 }
});
