import assert from "node:assert/strict";
import test from "node:test";
import {unzipSync} from "fflate";
import {assembleKitArchive} from "../lib/reviewer-kit-archive";
import {reviewerKit,validKitPath,type OpenReviewerKit} from "../lib/reviewer-kit";

const sha256="a".repeat(64);
const manifest={schemaVersion:"reviewer-kit/1.0",kitId:"demo",project:"synthetic-workspace-gym",datasetId:"dataset-one",
 sourceCheckout:"a".repeat(40),snapshotId:"snapshot-a",snapshotSha256:sha256,title:"Synthetic kit",purpose:"Inspect one approved file.",
 licenseNote:"Fixture use",scope:{taskIds:[],runIds:[],evidenceKind:"approved_reviewer"},
 basis:{dataset:sha256,tasks:[],runs:[],studies:[]},limitations:["Synthetic content only."],
 entries:[{artifactId:"demo-file",path:"notes/report.txt",bytes:4,sha256,ownerKind:"dataset",ownerId:"dataset-one",mediaType:"text/plain"}]};

test("rejects ambiguous paths, unsafe file ownership and oversize indexes before assembly",()=>{
 assert.equal(reviewerKit.safeParse(manifest).success,true);
 for(const path of ["../report.txt","/report.txt","a\\report.txt","notes/CON.txt","notes/private.txt","expected-result.txt",".dot.txt","x./a.txt"]){
  assert.equal(validKitPath(path),false,path);
 }
 const member=manifest.entries[0];
 for(const overrides of [{path:"MANIFEST.JSON",mediaType:"application/json"},{path:"notes/Report.TXT"},
  {path:"Notes/another.txt"},{path:"notes/report.txt/report.txt"},{path:"notes/extra.exe"},{path:"notes/extra.txt",bytes:10_000_000},
  {path:"notes/extra.txt",ownerId:"a-different-dataset"}]){
  assert.equal(reviewerKit.safeParse({...manifest,entries:[member,{...member,artifactId:"extra-file",...overrides}]}).success,false,
   JSON.stringify(overrides));
 }
 assert.equal(reviewerKit.safeParse({...manifest,project:"offsec-gym"}).success,false);
 assert.equal(reviewerKit.safeParse({...manifest,scope:{...manifest.scope,taskIds:["absent-from-basis"]}}).success,false);
});

test("ZIP stores exact bytes, checksum metadata and stable ordering",async()=>{
 const indexBytes=new TextEncoder().encode(JSON.stringify(manifest)).buffer;
 const payload=new TextEncoder().encode("abc\n").buffer;
 const selected={kit:reviewerKit.parse(manifest),index:{bytes:indexBytes.byteLength,sha256}} as OpenReviewerKit;
 const members=new Map([["notes/report.txt",payload]]);
 const first=await assembleKitArchive(selected,indexBytes,members).arrayBuffer();
 const second=await assembleKitArchive(selected,indexBytes,members).arrayBuffer();
 assert.deepEqual(Buffer.from(first),Buffer.from(second));
 const files=unzipSync(new Uint8Array(first));
 assert.deepEqual(Object.keys(files),["checksums.sha256","manifest.json","notes/report.txt"]);
 assert.deepEqual(Buffer.from(files["manifest.json"]),Buffer.from(indexBytes));
 assert.deepEqual(Buffer.from(files["notes/report.txt"]),Buffer.from(payload));
 assert.equal(new TextDecoder().decode(files["checksums.sha256"]),`${sha256}  manifest.json\n${sha256}  notes/report.txt\n`);
 assert.throws(()=>assembleKitArchive(selected,indexBytes,new Map([["notes/extra.txt",payload]])),/archive inputs/);
});
