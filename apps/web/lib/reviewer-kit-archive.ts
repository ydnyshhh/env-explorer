import {zipSync,type Zippable} from "fflate";
import {kitChecksumsName,kitManifestName,type OpenReviewerKit} from "./reviewer-kit";

export function assembleKitArchive(selected:OpenReviewerKit,manifest:ArrayBuffer,members:Map<string,ArrayBuffer>){
 const checksums=new Map(selected.kit.entries.map(entry=>[entry.path,entry.sha256]));
 checksums.set(kitManifestName,selected.index.sha256);
 if(members.size!==selected.kit.entries.length||selected.kit.entries.some(entry=>members.get(entry.path)?.byteLength!==entry.bytes)||
    manifest.byteLength!==selected.index.bytes)throw new Error("The archive inputs differ from the kit index.");
 const checksumText=[...checksums.keys()].sort().map(path=>`${checksums.get(path)}  ${path}\n`).join("");
 const content=new Map([...members].map(([path,bytes])=>[path,new Uint8Array(bytes)]));
 content.set(kitManifestName,new Uint8Array(manifest));
 content.set(kitChecksumsName,new TextEncoder().encode(checksumText));
 const files:Zippable=Object.create(null);
 for(const path of [...content.keys()].sort())files[path]=content.get(path)!;
 // Store mode bounds output size and keeps the verified member bytes intact.
 const bytes=zipSync(files,{level:0,mtime:new Date(2000,0,1)});
 return new Blob([bytes],{type:"application/zip"});
}
