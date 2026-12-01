import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,realpathSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";

const build=fileURLToPath(new URL("../apps/web/scripts/build.mjs",import.meta.url));
const placeholder="fixture-value-should-stay-private";

function fixture(t){
 const parent=realpathSync(tmpdir());
 const cwd=realpathSync(mkdtempSync(join(parent,"explorer-build-config-")));
 assert.equal(dirname(cwd),parent);
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const env={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,
  NEXT_PUBLIC_SUPABASE_URL:"https://fixture.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_synthetic-fixture-only"};
 return {run:extra=>spawnSync(process.execPath,[build,"hosted"],{cwd,env:{...env,...extra},encoding:"utf8"}),
  declare:(name)=>writeFileSync(join(cwd,".env.production.local"),`${name}=${placeholder}\n`)};
}

test("rejects known administrative values in inherited hosted configuration without echoing them",t=>{
 const f=fixture(t);
 for(const name of ["EXPLORER_SUPABASE_SERVICE_KEY","DATABASE_URL","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN"]){
  const result=f.run({[name]:placeholder});
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stderr,/Clear administrative credentials/);
  assert.doesNotMatch(result.stderr,new RegExp(placeholder));
 }
});

test("rejects administrative declarations in a frontend env file without echoing them",t=>{
 const f=fixture(t);
 for(const name of ["SUPABASE_DB_PASSWORD","GITHUB_OAUTH_CLIENT_SECRET"]){
  f.declare(name);
  const result=f.run({});
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stderr,/outside frontend environment files/);
  assert.doesNotMatch(result.stderr,new RegExp(placeholder));
 }
});
