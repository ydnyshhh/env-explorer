"use client";
import {useState} from "react";
import {Download} from "lucide-react";
import type {Slug} from "@/lib/contracts";
import {reviewerCollectionTitle} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {Empty,Loading,Panel,Problem} from "./common";

export function ArtifactList({project,ids}:{project:Slug;ids:string[]}){
 const files=[...new Set(ids)].filter(id=>!/^review-(?:kit(?:-file)?|qa)-v1-/.test(id));
 if(ids.length&&!files.length)return null;
 return <Panel title="Approved files">{files.length?<div className="panel-body">{files.map(id=><Artifact key={id} id={id} project={project}/>)}</div>:<Empty title="No approved downloads" text="This record has no file authorized for download."/>}</Panel>;
}
function Artifact({project,id}:{project:Slug;id:string}){
 const {source,access}=useResearch();
 const {value,error}=useRecords("artifact",{project,id,size:1});
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 if(error)return <Problem text={error}/>;
 if(!value)return <Loading/>;
 const item=value.rows[0];
 if(!item)return <p className="muted">File unavailable.</p>;
 async function download(){
  if(!source)return;
  setBusy(true);setMessage("");
  try{
   const blob=await source.download(item);
   const object=URL.createObjectURL(new Blob([blob],{type:"application/octet-stream"}));
   const anchor=document.createElement("a");anchor.href=object;anchor.download=item.sha256.slice(0,12)+"."+item.format;anchor.click();
   window.setTimeout(()=>URL.revokeObjectURL(object),1000);
   setMessage("Download verified.");
  }catch(e){setMessage(e instanceof Error?e.message:"Download unavailable.");}
  finally{setBusy(false);}
 }
 return <article><h3>{item.title}</h3><p>{item.format.toUpperCase()} · {item.bytes.toLocaleString()} bytes</p><p><code>SHA-256 {item.sha256}</code></p><p className="muted">Scope · {reviewerCollectionTitle}</p>
 {access==="local"?<p className="muted">Use the approved original export on disk.</p>:<button className="button" disabled={busy} onClick={download}><Download size={15}/>{busy?"Verifying…":"Download approved file"}</button>}{message&&<p role="status">{message}</p>}</article>;
}
