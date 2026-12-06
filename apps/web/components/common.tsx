"use client";
import Link from "next/link";
import {ArrowUpRight,ChevronLeft,ChevronRight,FileQuestion,HardDrive,Info} from "lucide-react";
import type {ReactNode} from "react";
import type {Kind,RecordMap,ReviewLineage,Slug,Source} from "@/lib/contracts";
import {LocalDataSource} from "@/lib/data";
import {useResearch} from "@/lib/session";
import {sourceHref} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {CopyButton} from "./technical";

export function Heading({title,description,aside,eyebrow}:{title:string;description?:string;aside?:ReactNode;eyebrow?:string}){
 return <header className="page-heading"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description&&<p>{description}</p>}</div>{aside}</header>;
}
export function Panel({title,children,aside}:{title?:string;children:ReactNode;aside?:ReactNode}){
 return <section className="panel">{title&&<div className="panel-head"><h2>{title}</h2>{aside}</div>}{children}</section>;
}
export function Empty({title="Evidence unavailable",text="This entry has no evidence available to your current collection.",back}:{title?:string;text?:string;back?:string}){
 return <div className="empty"><span className="empty-icon"><FileQuestion size={20}/></span><h2>{title}</h2><p>{text}</p>{back&&<Link className="button" href={back}>Return to index</Link>}</div>;
}
export function Loading(){return <div className="loading" role="status"><span className="sr-only">Loading research data</span><i/><i/><i/></div>;}
export function Problem({text,retry=true}:{text:string;retry?:boolean}){return <div className="notice problem" role="alert"><Info size={16}/><p>{text}</p>{retry&&<button type="button" className="button" onClick={()=>window.location.reload()}>Retry</button>}</div>;}
export function Badge({children,tone}:{children:ReactNode;tone?:"success"|"warning"|"danger"|"selected"}){return <span className="badge" data-tone={tone}>{children}</span>;}
export function Status({value}:{value:string}){
 const normalized=value.toLowerCase().replaceAll("_"," ");
 const tone=/fail|invalid|denied|error/.test(normalized)?"danger":
  /pending|partial|incomplete|truncat|censored|ungraded|unavailable/.test(normalized)?"warning":
  /^(pass|complete|completed|submitted|score valid|reference replayed)$/.test(normalized)?"success":undefined;
 return <Badge tone={tone}>{normalized}</Badge>;
}
export function useLocalOrigin(kind:Kind,project:Slug,id:string){
 const {source}=useResearch();
 return source instanceof LocalDataSource?source.origin(kind,project,id):undefined;
}
export function LocalReceipt({kind,project,id}:{kind:Kind;project:Slug;id:string}){
 const origin=useLocalOrigin(kind,project,id);
 if(!origin)return null;
 return <Panel title="Local source receipt" aside={<Badge>Local only</Badge>}>
  <div className="panel-body receipt"><HardDrive size={16}/><div><code>{origin.path}{origin.line?"#L"+origin.line:""}</code><p className="meta">SHA-256 <code>{origin.sha256}</code></p><p className="meta">Checkout <code>{origin.checkout}</code></p></div><CopyButton value={origin.sha256} label="source digest"/></div>
 </Panel>;
}
export function ReviewReceipt({lineage}:{lineage?:ReviewLineage}){
 if(!lineage)return null;
 return <Panel title="Source evidence receipt">
  <Facts items={[
   ["Data snapshot",<code key="snapshot">{lineage.snapshotId}</code>],
   ["Source artifact",<code key="artifact">{lineage.artifactId}</code>],
   ["Recorded source checkout",<code key="checkout">{lineage.sourceCheckout}</code>],
   ["Protocol",<code key="protocol">{lineage.protocol}</code>],
   ["Projection",<code key="projection">{lineage.projectionVersion}</code>],
  ]}/>
  <div className="panel-body receipt"><div>
   <p className="meta">Artifact SHA-256 <code>{lineage.artifactSha256}</code></p>
   <p className="meta">Snapshot SHA-256 <code>{lineage.snapshotSha256}</code></p>
  </div><CopyButton value={lineage.artifactSha256} label="source digest"/></div>
 </Panel>;
}
export function Provenance({project,reference,version,children}:{project:Slug;reference:Source;version?:RecordMap["project"];children?:ReactNode}){
 const {value}=useRecords("project",{project,size:1},!version);
 const sha=version?.sha??value?.rows[0]?.sha;
 return sha?<a className="source-link" href={sourceHref(project,sha,reference)} target="_blank" rel="noreferrer">{children??<code>{reference.path}</code>}<ArrowUpRight size={13}/></a>:<code>{reference.path}</code>;
}
export function Facts({items}:{items:[string,ReactNode][]}){
 return <dl className="facts">{items.filter(([,value])=>value!==null&&value!==undefined&&value!=="").map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export function TaskAtAGlance({work,assessment,success,projectScope=false}:{work:string;assessment:string;success:string;projectScope?:boolean}){
 return <Panel title="Task at a glance"><Facts items={[
  ["What the agent is asked to do",work],
  [projectScope?"Project focus":"What it tests",assessment],
  ["What counts as success",success],
 ]}/></Panel>;
}
export function Pager({page,count,size,onPage}:{page:number;count:number;size:number;onPage:(p:number)=>void}){
 const last=Math.max(1,Math.ceil(count/size));
 return <div className="pager"><span>{count>0&&page<=last?((page-1)*size+1)+"–"+Math.min(page*size,count)+" of ":""}{count} records</span><div><button className="icon-button" aria-label="Previous page" onClick={()=>onPage(page-1)} disabled={page<=1}><ChevronLeft size={16}/></button><span>Page {page} of {last}</span><button className="icon-button" aria-label="Next page" onClick={()=>onPage(page+1)} disabled={page>=last}><ChevronRight size={16}/></button></div></div>;
}
