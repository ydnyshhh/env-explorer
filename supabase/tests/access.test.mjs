import assert from "node:assert/strict";
import test from "node:test";
import {createHash,randomUUID} from "node:crypto";
import {spawnSync} from "node:child_process";

const url=process.env.EXPLORER_TEST_API_URL??"http://127.0.0.1:54381";
const publicKey=process.env.EXPLORER_TEST_PUBLIC_KEY;
const serviceKey=process.env.EXPLORER_TEST_SERVICE_KEY;
const pgContainer=process.env.EXPLORER_TEST_PG_CONTAINER??"supabase_db_environment-explorer-local";
assert.match(url,/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/,"Integration tests are local-only");
assert.ok(publicKey&&serviceKey,"Provide keys from the disposable local Supabase instance");

const sql=(input)=>{
 const result=spawnSync("docker",["exec","-i",pgContainer,"psql","-U","postgres","-d","postgres","-q","-v","ON_ERROR_STOP=1"],{input,encoding:"utf8"});
 assert.equal(result.status,0,result.stderr||"Disposable Postgres call failed");
};
async function req(path,{method="GET",as,admin=false,body,headers={}}={}){
 const key=admin?serviceKey:publicKey;
 const auth=as??(key.startsWith("eyJ")?key:null);
 const response=await fetch(url+path,{method,headers:{apikey:key, ...(auth?{Authorization:"Bearer "+auth}:{}),"Content-Type":"application/json",...headers},
  body:body===undefined?undefined:typeof body==="string"||body instanceof Uint8Array?body:JSON.stringify(body)});
 return response;
}
async function json(response){
 const body=await response.text();
 assert.ok(response.ok,"Status "+response.status+" "+body);
 return body?JSON.parse(body):undefined;
}
async function rpc(name,body,admin=true,as){
 return req("/rest/v1/rpc/"+name,{method:"POST",admin,as,body});
}
async function user(label){
 const email=label+"-"+randomUUID()+"@example.invalid", password=randomUUID()+"a1A!";
 const created=await json(await req("/auth/v1/admin/users",{method:"POST",admin:true,body:{email,password,email_confirm:true}}));
 const session=await json(await req("/auth/v1/token?grant_type=password",{method:"POST",body:{email,password}}));
 return {id:created.id,token:session.access_token};
}
const hash=value=>createHash("sha256").update(value).digest("hex");
const project="policy-shift",revision="a".repeat(40),source={path:"README.md",start:1};
const blob=Buffer.from("Local authorization test\n");
function collection(name){
 return {slug:name+"-"+randomUUID().slice(0,8),id:randomUUID(),digest:hash(randomUUID())};
}
function records(c){
 const row=(kind,key,body)=>({id:randomUUID(),project,key,kind,revision,
  classification:["task","run","event","artifact"].includes(kind)?"approved_reviewer":"public_documentation",body});
 const objectPath="approved/"+c.slug+"/"+hash(project+"/"+revision)+"/"+hash(blob)+".txt";
 return [
  row("project",project,{slug:project,title:"Synthetic project",sha:revision,source}),
  row("environment","env-fixture",{project,id:"scenario-fixture",key:"env-fixture",title:"Synthetic environment",source}),
  row("study","study-fixture",{project,id:"study-fixture",title:"Synthetic aggregate",source}),
  row("task","task-fixture",{project,id:"task-fixture",environment:"env-fixture",title:"Synthetic task",source,artifactIds:["file-fixture"],prompt:"Fixture prompt",previews:[{path:"public.txt",text:"Fixture preview"}]}),
  row("run","run-fixture",{project,id:"run-fixture",task:"task-fixture",study:"study-fixture",source}),
  row("event","event-fixture",{project,id:"event-fixture",run:"run-fixture",sequence:0,source}),
  row("dataset","dataset-fixture",{project,id:"dataset-fixture",title:"Synthetic dataset",source}),
  row("graph","graph-fixture",{project,id:"graph-fixture",title:"Synthetic diagram",source}),
  row("artifact","file-fixture",{project,id:"file-fixture",title:"Synthetic text",source,objectPath,bucket:"research-artifacts",bytes:blob.length,sha256:hash(blob),format:"txt"}),
 ];
}
const objectPath=(rows)=>rows.find(r=>r.kind==="artifact").body.objectPath;
const objectUrl=(path)=>"/storage/v1/object/authenticated/research-artifacts/"+path;
const signUrl=(path)=>"/storage/v1/object/sign/research-artifacts/"+path;
const list=(query,as,more={})=>req("/rest/v1/research_records?"+query,{as,...more});
async function stage(rows){
 return json(await req("/storage/v1/object/research-artifacts/"+objectPath(rows),{method:"POST",admin:true,body:blob,headers:{"Content-Type":"application/octet-stream","x-upsert":"false"}}));
}
const batch=(c,rows)=>({collection_slug:c.slug,manifest_digest:c.digest,manifest_body:{schemaVersion:"1.0",collection:c.slug},payload:rows});
const membership=(c,u,enable_reviewer=true,expiry=null,admin=true)=>rpc("explorer_membership",{collection_slug:c.slug,reviewer_user:u.id,enable_reviewer,expiry},admin,u.token&&(!admin?u.token:undefined));
function deny(res){assert.ok([400,401,403,404].includes(res.status),"Unexpected denial status "+res.status);}

test("reviewer grants, pending batch isolation, retry, direct REST, storage, expiry and revocation",async()=>{
 const a=collection("test-alpha"),b=collection("test-bravo");
 const [one,two,unassigned]=await Promise.all([user("alpha"),user("bravo"),user("unassigned")]);
 const ra=records(a),rb=records(b);
 sql("insert into public.collections(id,slug,name,enabled) values "+
     "('"+a.id+"','"+a.slug+"','Synthetic alpha',true),('"+b.id+"','"+b.slug+"','Synthetic bravo',true);");
 await json(await membership(a,one));await json(await membership(b,two));
 for(const set of [ra,rb])await stage(set);
 deny(await req(objectUrl(objectPath(ra)),{as:one.token}));
 deny(await req(signUrl(objectPath(ra)),{as:one.token,method:"POST",body:{expiresIn:60}}));
 const broken=ra.filter(row=>row.kind!=="environment");
 deny(await rpc("explorer_publish",batch(a,broken)));
 const malformed=ra.map(row=>row.kind==="artifact"?{...row,body:{...row.body,bucket:"unexpected-bucket"}}:row);
 deny(await rpc("explorer_publish",batch(a,malformed)));
 const foreignObject=ra.map(row=>row.kind==="artifact"?{...row,body:{...row.body,objectPath:objectPath(rb)}}:row);
 deny(await rpc("explorer_publish",batch(a,foreignObject)));
 assert.deepEqual(await json(await list("select=id",one.token)),[]);
 assert.equal((await json(await rpc("explorer_publish",batch(a,ra)))).reused,false);
 assert.equal((await json(await rpc("explorer_publish",batch(a,ra)))).reused,true);
 deny(await rpc("explorer_publish",batch(a,ra.map(r=>r.kind==="task"?{...r,body:{...r.body,title:"conflict"}}:r))));
 assert.equal((await json(await rpc("explorer_publish",batch(b,rb)))).records,rb.length);
 const proof=await json(await rpc("explorer_verify",{collection_slug:a.slug,manifest_digest:a.digest}));
 assert.equal(proof.records,ra.length);
 deny(await rpc("explorer_verify",{collection_slug:a.slug,manifest_digest:a.digest},false,one.token));
 deny(await membership(b,one,true,null,false));
 assert.deepEqual(await json(await list("select=id",undefined,{headers:{Prefer:"count=exact"}})),[]);
 assert.deepEqual(await json(await list("select=id",unassigned.token)),[]);
 assert.deepEqual(await json(await req("/rest/v1/collections?select=id",{as:unassigned.token})),[]);
 const visible=await json(await list("select=id,kind,collections(slug)&order=kind",one.token,{headers:{Prefer:"count=exact"}}));
 assert.equal(visible.length,ra.length);
 assert.ok(visible.every(r=>r.collections.slug===a.slug));
 const compact=await json(await list("kind=eq.task&select=summary_body,preview_count",one.token));
 assert.equal(compact[0].preview_count,1);
 assert.equal(compact[0].summary_body.prompt,"");
 assert.deepEqual(compact[0].summary_body.previews,[]);
 for(const item of rb)assert.deepEqual(await json(await list("select=id,body&id=eq."+item.id,one.token)),[]);
 assert.deepEqual(await json(await list("select=id&collection_id=eq."+b.id+"&title=ilike.*Synthetic*",one.token)),[]);
 const count=await list("select=id&collection_id=eq."+b.id,one.token,{method:"HEAD",headers:{Prefer:"count=exact"}});
 assert.equal(count.headers.get("content-range"),"*/0");
 for(const method of ["POST","PATCH","DELETE"]){
  deny(await list("id=eq."+ra[0].id,one.token,{method,body:method==="DELETE"?undefined:{title:"Attempt"}}));
 }
 const pending=hash(randomUUID()),pendingId=randomUUID(),blockedId=randomUUID();
 sql("insert into explorer_private.batches(collection_id,digest,manifest) values ('"+a.id+"','"+pending+"','{}');"+
  "insert into public.research_records(id,collection_id,batch_digest,kind,project_slug,source_key,revision,classification,approved,body) values "+
  "('"+pendingId+"','"+a.id+"','"+pending+"','dataset','policy-shift','pending-test','"+revision+"','public_documentation',true,'{\"project\":\"policy-shift\",\"id\":\"pending-test\"}'),"+
  "('"+blockedId+"','"+a.id+"','"+a.digest+"','dataset','policy-shift','unapproved-test','"+revision+"','public_documentation',false,'{\"project\":\"policy-shift\",\"id\":\"unapproved-test\"}');");
 for(const id of [pendingId,blockedId])assert.deepEqual(await json(await list("select=id&id=eq."+id,one.token)),[]);
 deny(await req(objectUrl(objectPath(rb)),{as:one.token}));
 deny(await req(signUrl(objectPath(rb)),{as:one.token,method:"POST",body:{expiresIn:60}}));
 deny(await req("/storage/v1/object/public/research-artifacts/"+objectPath(ra)));
 const direct=await req(objectUrl(objectPath(ra)),{as:one.token});
 assert.equal(direct.status,200);assert.deepEqual(Buffer.from(await direct.arrayBuffer()),blob);
 sql("insert into explorer_private.public_record_grants(collection_id,record_id) "+
  "select collection_id,id from public.research_records where collection_id='"+a.id+"' and id in ("+
  [...ra.map(row=>row.id),pendingId,blockedId].map(id=>"'"+id+"'").join(",")+");"+
  "update public.collections set public_browse=true where id='"+a.id+"';");
 const publicRows=await json(await list("select=id"));
 assert.deepEqual(new Set(publicRows.map(row=>row.id)),new Set(ra.map(row=>row.id)));
 assert.deepEqual(await json(await req("/rest/v1/collections?select=id")),[{id:a.id}]);
 const publicRun=await json(await req("/rest/v1/research_environment_runs?select=id"));
 assert.deepEqual(publicRun,[{id:ra.find(row=>row.kind==="run").id}]);
 assert.deepEqual(Buffer.from(await (await req(objectUrl(objectPath(ra)))).arrayBuffer()),blob);
 deny(await req(objectUrl(objectPath(rb))));
 const laterId=randomUUID();
 sql("insert into public.research_records(id,collection_id,batch_digest,kind,project_slug,source_key,revision,classification,approved,body) "+
  "values ('"+laterId+"','"+a.id+"','"+a.digest+"','dataset','policy-shift','later-test','"+revision+"','public_documentation',true,"+
  "'{\"project\":\"policy-shift\",\"id\":\"later-test\"}');");
 assert.deepEqual(await json(await list("select=id&id=eq."+laterId)),[]);
 deny(await list("id=eq."+ra[0].id,undefined,{method:"PATCH",body:{approved:false}}));
 sql("update public.collections set public_browse=false where id='"+a.id+"';");
 assert.deepEqual(await json(await list("select=id")),[]);
 deny(await req(objectUrl(objectPath(ra))));
 const signed=await json(await req(signUrl(objectPath(ra)),{as:one.token,method:"POST",body:{expiresIn:3}}));
 assert.ok(signed.signedURL);
 const signedHref=url+(signed.signedURL.startsWith("/storage/v1")?"":"/storage/v1")+signed.signedURL;
 assert.equal((await fetch(signedHref)).status,200);
 const revoke=await json(await rpc("explorer_revoke_record",{collection_slug:b.slug,record_uuid:rb.find(r=>r.kind==="task").id}));
 assert.equal(revoke,4);
 deny(await req(objectUrl(objectPath(rb)),{as:two.token}));
 sql("update explorer_private.members set expires_at=now()-interval '1 second' where collection_id='"+a.id+"' and user_id='"+one.id+"';");
 assert.deepEqual(await json(await list("select=id",one.token)),[]);
 deny(await req(signUrl(objectPath(ra)),{as:one.token,method:"POST",body:{expiresIn:60}}));
 await json(await membership(a,one));
 await json(await membership(a,one,false));
 assert.deepEqual(await json(await list("select=id",one.token)),[]);
 deny(await req(objectUrl(objectPath(ra)),{as:one.token}));
 await new Promise(resolve=>setTimeout(resolve,3500));
 deny(await fetch(signedHref));
 await json(await membership(a,one));
 const replacement={...a,digest:hash(randomUUID())}, newRevision="b".repeat(40);
 const corrected=ra.filter(r=>["project","dataset"].includes(r.kind)).map(r=>({...r,id:randomUUID(),revision:newRevision,
  body:r.kind==="project"?{...r.body,sha:newRevision}:r.body}));
 const supersession=batch(replacement,corrected);
 supersession.manifest_body.supersedes={[project]:revision};
 assert.equal((await json(await rpc("explorer_publish",supersession))).records,2);
 assert.deepEqual((await json(await list("select=revision",one.token))).map(row=>row.revision),[newRevision,newRevision]);
 assert.equal((await json(await rpc("explorer_verify",{collection_slug:a.slug,manifest_digest:a.digest}))).records,ra.length);
 deny(await req(objectUrl(objectPath(ra)),{as:one.token}));
 sql("update public.collections set expires_at=now()-interval '1 second' where id='"+b.id+"';");
 assert.deepEqual(await json(await list("select=id",two.token)),[]);
});
