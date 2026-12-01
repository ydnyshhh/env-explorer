import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import rawEvidence from "../lib/capability-evidence.json";
import rawCatalog from "../lib/public-catalog.json";
import {parseCapabilityEvidence,verifyCapabilityProject} from "../lib/capabilities";
import {catalog} from "../lib/contracts";

const projects=catalog.parse(rawCatalog);
const manifest=parseCapabilityEvidence(rawEvidence,projects);
const verified=await Promise.all(projects.projects.map(verifyCapabilityProject));
if (verified.some(project=>!project.revisionVerified)) throw new Error("Capability revision does not match the pinned source catalog.");

// Local maintainers can verify source anchors without checking out, changing or
// running anything from the four source repositories. CI validates the catalog join.
if (process.argv.includes("--check-pinned-sources")) {
 const sources=fileURLToPath(new URL("../../../.local/sources/",import.meta.url));
 for (const project of verified) {
  const references=manifest.projects.find(entry=>entry.project===project.slug)!.references;
  const files=new Map<string,number>();
  for (const {path,start,end=start} of Object.values(references)) {
   if (!files.has(path)) {
    const body=execFileSync("git",["-C",sources+project.slug,"show",project.sha+":"+path],
     {encoding:"utf8",maxBuffer:2_000_000,stdio:["ignore","pipe","pipe"]});
    files.set(path,body.trimEnd().split(/\r?\n/).length);
   }
   if (end>files.get(path)!) throw new Error(`Capability anchor outside ${project.slug}/${path} at lines ${start}–${end}.`);
  }
 }
}

const claims=manifest.projects.reduce((count,project)=>count+project.capabilities.length,0);
const properties=manifest.projects.reduce((count,project)=>count+project.technical.length,0);
console.log(`Validated ${claims} capability claims and ${properties} technical characteristics.`);
