import {readdir,readFile,stat} from "node:fs/promises";
import {join,resolve} from "node:path";
const root=resolve(process.argv[2]??"apps/web/out");
const hosted=process.argv.includes("--hosted");
const suspicious=[
 /sb_secret_[A-Za-z0-9_-]{16,}/i,/-----BEGIN [A-Z ]*PRIVATE KEY-----/,
 /gh[pousr]_[A-Za-z0-9_]{16,}/,/AKIA[A-Z0-9]{16}/,/eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{16,}/,
 /dashboard\/public\/data-v2|reviewer_only\/|\.local\/sources\//i,
 /fixture-001|Synthetic local test fixture/,
 /tabular-d2-s5-77c6c9cb|swg\.validation\.retrieval_workspace\.migration_plan_bundle\.d3\.s84|research-evidence\.json|prime-exports\/|research-traces\/|prime-hosted-116/i,
];
if(hosted)suspicious.push(/18fb25bde57e41f65f8f36ac9ed5525d0e192de5|118 attempts, 62 valid submissions|base_in_distribution|workspace split policy/i);
let files=0,bytes=0,largest=0;
const violations=[];
async function walk(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const p=join(dir,entry.name);
  if(entry.isDirectory()){await walk(p);continue;}
  files++;const size=(await stat(p)).size;bytes+=size;largest=Math.max(largest,size);
  if(/\.(html|js|css|json|txt|map)$/.test(entry.name)){
   const contents=await readFile(p,"utf8");
   if(suspicious.some(pattern=>pattern.test(contents)))violations.push(p.slice(root.length+1));
  }
 }
}
await walk(root);
if(violations.length||files>20000||largest>25*1024*1024){
 console.error(JSON.stringify({files,bytes,largest,violations},null,2));process.exit(1);
}
console.log(JSON.stringify({files,bytes,largest,mode:hosted?"hosted":"local",violations},null,2));
