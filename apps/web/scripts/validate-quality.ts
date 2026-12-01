import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import rawEvidence from "../lib/quality-evidence.json";
import rawCatalog from "../lib/public-catalog.json";
import {catalog} from "../lib/contracts";
import {parseQualityEvidence,verifyQualityProject} from "../lib/quality";

const data=catalog.parse(rawCatalog);
const manifest=parseQualityEvidence(rawEvidence,data);
const checkouts=fileURLToPath(new URL("../../../.local/sources/",import.meta.url));
for(const project of data.projects){
 if(!await verifyQualityProject(project))throw new Error("Quality revision differs from the pinned catalog.");
 if(!process.argv.includes("--check-pinned-sources"))continue;
 const entry=manifest.projects.find(item=>item.project===project.slug)!;
 const files=new Map<string,number>();
 for(const {path,end} of entry.checks.flatMap(check=>check.sources)){
  if(!files.has(path)){
   const code=execFileSync("git",["-C",checkouts+project.slug,"show",project.sha+":"+path],
    {encoding:"utf8",maxBuffer:2_000_000,stdio:["ignore","pipe","pipe"]});
   files.set(path,code.trimEnd().split(/\r?\n/).length);
  }
  if(end>files.get(path)!)throw new Error(`Quality source range exceeds ${project.slug}/${path}.`);
 }
}
const counts=manifest.projects.map(entry=>`${entry.project} ${entry.checks.length}`);
console.log(`Validated quality evidence for ${counts.join(", ")}.`);
