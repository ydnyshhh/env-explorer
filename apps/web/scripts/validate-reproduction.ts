import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import rawCatalog from "../lib/public-catalog.json";
import rawGuides from "../lib/reproduction-guides.json";
import rawVerifications from "../lib/reproduction-verifications.json";
import {catalog} from "../lib/contracts";
import {activeReproductionGuides,parseReproductionGuides,parseReproductionVerifications} from "../lib/reproduction";

const publicCatalog=catalog.parse(rawCatalog);
const audited=parseReproductionGuides(rawGuides,publicCatalog);
const receipts=parseReproductionVerifications(rawVerifications,audited);
const sources=fileURLToPath(new URL("../../../.local/sources/",import.meta.url));
let count=0;

for(const entry of audited.projects){
 const project=publicCatalog.projects.find(row=>row.slug===entry.project);
 if(!project||!await activeReproductionGuides(project,entry))throw new Error("Reproduction revision is stale.");
 if(process.argv.includes("--check-pinned-sources")){
  const files=new Map<string,number>();
  for(const ref of Object.values(entry.references)){
   if(!files.has(ref.path)){
    const body=execFileSync("git",["-C",sources+project.slug,"show",project.sha+":"+ref.path],{
     encoding:"utf8",maxBuffer:2_000_000,stdio:["ignore","pipe","pipe"],
    });
    files.set(ref.path,body.trimEnd().split(/\r?\n/).length);
   }
   if(ref.end>(files.get(ref.path)??0))throw new Error(`Invalid anchor in ${entry.project}/${ref.path} at line ${ref.end}.`);
  }
 }
 count+=entry.guides.length;
}

console.log(`Validated ${count} reproduction guides and ${receipts.receipts.length} local verification receipts.`);
