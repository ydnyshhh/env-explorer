"use client";

import Link from "next/link";
import {Archive,ArrowRight,Download} from "lucide-react";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {slugs,type RecordMap} from "@/lib/contracts";
import type {ResearchDataSource} from "@/lib/data";
import {kitKey,kitRecordKey,openReviewerKit,refreshReviewerKit,usableKitIndex,type KitEntry,type OpenReviewerKit} from "@/lib/reviewer-kit";
import {asSlug,href,isReviewerKitIndex,labels,pageNumber,reviewerKitPrefix} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,Pager,Panel,Problem,ReviewReceipt} from "./common";

type Dataset=RecordMap["dataset"];
type Artifact=RecordMap["artifact"];
type CatalogEntry={dataset:Dataset;indexes:Artifact[]};
const unavailable="The selected kit is unavailable in this collection or did not pass verification.";
const pageSize=8;

async function findIndexes(source:ResearchDataSource,datasets:Dataset[],signal:AbortSignal){
 const allowed=datasets.filter(dataset=>dataset.project!=="offsec-gym"&&dataset.lineage&&dataset.artifactIds?.some(isReviewerKitIndex));
 const indexes:Artifact[]=[];
 for(const project of new Set(allowed.map(dataset=>dataset.project))){
  const ids=[...new Set(allowed.filter(dataset=>dataset.project===project).flatMap(dataset=>dataset.artifactIds!.filter(isReviewerKitIndex)))];
  for(let i=0;i<ids.length;i+=25){
   signal.throwIfAborted();
   const batch=ids.slice(i,i+25);
   const result=await source.list("artifact",{project,ids:batch,size:25},signal);
   indexes.push(...result.rows.filter(artifact=>artifact.project===project&&batch.includes(artifact.id)));
  }
 }
 return allowed.flatMap(dataset=>{
  const found=indexes.filter(artifact=>usableKitIndex(dataset,artifact)&&
   indexes.filter(candidate=>candidate.project===artifact.project&&candidate.id===artifact.id).length===1);
  return found.length?[{dataset,indexes:found}]:[];
 });
}

export function ReviewerKits(){
 const {source,offline,access}=useResearch();
 const {params,change}=useUrl();
 const project=asSlug(params.get("project")), requestedDataset=params.get("dataset"), requestedKit=params.get("kit");
 const page=pageNumber(params.get("page"));
 const invalid=(params.has("project")&&!project)||(requestedDataset!==null&&(!project||!kitRecordKey.test(requestedDataset)))||
  (requestedKit!==null&&(!requestedDataset||!kitKey.test(requestedKit)));
 const projects=useRecords("project",{size:slugs.length});
 const visible=!project||projects.value?.rows.some(row=>row.slug===project);
 const availableSource=access==="authorized"||offline;
 const data=useRecords("dataset",{project,id:requestedDataset??undefined,size:requestedDataset?2:pageSize,page:requestedDataset?1:page},
  availableSource&&!invalid&&!!visible&&project!=="offsec-gym");
 const [indexState,setIndexState]=useState<{source:ResearchDataSource;data:typeof data.value;entries?:CatalogEntry[];failed?:boolean}>();
 const current=indexState?.source===source&&indexState?.data===data.value?indexState:undefined;
 useEffect(()=>{
  if(!source||!data.value)return;
  const result=data.value, controller=new AbortController();
  void findIndexes(source,result.rows,controller.signal).then(entries=>{
   if(!controller.signal.aborted)setIndexState({source,data:result,entries});
  }).catch(()=>{
   if(!controller.signal.aborted)setIndexState({source,data:result,failed:true});
  });
  return ()=>controller.abort();
 },[source,data.value]);

 const selection=current?.entries?.find(entry=>entry.dataset.id===requestedDataset&&entry.dataset.project===project);
 const index=requestedKit?selection?.indexes.find(artifact=>artifact.id===reviewerKitPrefix+requestedKit):selection?.indexes[0];
 return <><Heading title="Reviewer sample kits" description="Inspect selected evidence and save approved files for offline verification."/>
 <Panel title="Collection scope"><div className="panel-body">
  <label className="field">Kit project<select value={project??""} onChange={event=>change({project:event.target.value||null,dataset:null,kit:null,page:null})}>
   <option value="">All accessible projects</option>
   {projects.value?.rows.filter(row=>row.slug!=="offsec-gym").map(row=><option value={row.slug} key={row.slug}>{labels[row.slug]}</option>)}
  </select></label>
  {requestedDataset&&<Link className="quiet-link" href={href("/reviewer-kits/",{project})}>All sample kits <ArrowRight size={14}/></Link>}
 </div></Panel>
 {invalid||project==="offsec-gym"||projects.value&&!visible?<Empty title="Not available in this collection"/>:
  !availableSource?<Empty title="Not available in this collection" text="This source has public documentation. Downloadable kits require an authorized reviewer collection."/>:
  data.error||current?.failed||projects.error?<Problem text={unavailable}/>:
  !data.value||!current?.entries?<Loading/>:
  requestedDataset?(data.value.count===1&&selection&&index?<>
   {selection.indexes.length>1&&<Panel title="Kit versions"><div className="panel-body"><label className="field">Selected kit<select value={index.id.slice(reviewerKitPrefix.length)}
    onChange={event=>change({kit:event.target.value})}>{selection.indexes.map(item=><option key={item.id} value={item.id.slice(reviewerKitPrefix.length)}>{item.title}</option>)}</select></label></div></Panel>}
   {offline?<Panel title={index.title}><div className="panel-body"><p>This offline metadata contains the approved index reference. Open the original export on disk to verify and package the files.</p><Facts items={[["Index SHA-256",<code key="hash">{index.sha256}</code>],["Dataset",selection.dataset.title]]}/></div></Panel>:
    source&&<KitDetail key={index.id+"/"+index.sha256} source={source} dataset={selection.dataset} index={index}/>}
  </>:<Empty title="Not available in this collection" text={unavailable}/>):
  <Panel title="Available kit indexes">
   {current.entries.length?<div className="research-list">{current.entries.flatMap(({dataset,indexes})=>indexes.map(item=>
    <Link prefetch={false} className="study-row" key={dataset.project+"/"+dataset.id+"/"+item.id}
     href={href("/reviewer-kits/",{project:dataset.project,dataset:dataset.id,kit:item.id.slice(reviewerKitPrefix.length)})}>
     <Archive size={16}/><span><strong>{item.title}</strong><small>{labels[dataset.project]} · {dataset.title}</small></span><ArrowRight size={14}/>
    </Link>))}</div>:<Empty title="Not available in this collection" text="This page of accessible dataset profiles contains no approved kit index."/>}
   <Pager page={page} count={data.value.count} size={pageSize} onPage={next=>change({page:next===1?null:next})}/>
  </Panel>}
 </>;
}

function KitDetail({source,dataset,index}:{source:ResearchDataSource;dataset:Dataset;index:Artifact}){
 const [state,setState]=useState<{source:ResearchDataSource;dataset:Dataset;index:Artifact;value?:OpenReviewerKit;failed?:boolean}>();
 useEffect(()=>{
  const controller=new AbortController();
  void openReviewerKit(source,dataset,index,controller.signal).then(value=>{
   if(!controller.signal.aborted)setState({source,dataset,index,value});
  }).catch(()=>{
   if(!controller.signal.aborted)setState({source,dataset,index,failed:true});
  });
  return ()=>controller.abort();
 },[source,dataset,index]);
 if(state?.source!==source||state?.dataset!==dataset||state?.index!==index)return <Loading/>;
 if(!state.value)return <Problem text={unavailable}/>;
 return <KitContents source={source} selected={state.value} datasetTitle={dataset.title}/>;
}

function saveFile(blob:Blob,name:string){
 const url=URL.createObjectURL(blob);
 const anchor=document.createElement("a");
 anchor.href=url;anchor.download=name;anchor.click();
 window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function KitContents({source,selected,datasetTitle}:{source:ResearchDataSource;selected:OpenReviewerKit;datasetTitle:string}){
 const {kit}=selected;
 const usage=kit.scope.runIds.length?"Research evidence":kit.entries.some(entry=>entry.ownerKind==="task")?"Environment demonstration":
  kit.scope.taskIds.length?"Quick inspection":"Dataset documentation";
 const active=useRef<AbortController|undefined>(undefined);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 const [preview,setPreview]=useState<{path:string;text:string}>();
 useLayoutEffect(()=>{
  const onDisconnect=()=>active.current?.abort();
  window.addEventListener("offline",onDisconnect);
  return ()=>{active.current?.abort();active.current=undefined;window.removeEventListener("offline",onDisconnect);};
 },[source,selected]);
 const env=selected.tasks[0]?.environment;
 const total=kit.entries.reduce((sum,entry)=>sum+entry.bytes,0);

 async function perform(action:"zip"|"manifest"|"preview"|"file",entry?:KitEntry){
  if(active.current)return;
  const controller=new AbortController(),{signal}=controller;
  active.current=controller;
  setBusy(true);setPreview(undefined);setFailed(false);setMessage("Checking current access…");
  try{
   const current=await refreshReviewerKit(source,selected,signal);
   let output=selected.raw,name="manifest.json";
   if(action==="zip"){
    const members=new Map<string,ArrayBuffer>();
    let position=0;
    async function loadMember(){
     for(let next=position++;next<kit.entries.length;next=position++){
      signal.throwIfAborted();
      const member=kit.entries[next];
      const blob=await source.download(current.artifacts.get(member.artifactId)!,signal);
      signal.throwIfAborted();
      members.set(member.path,await blob.arrayBuffer());
      if(!signal.aborted)setMessage(`${members.size} of ${kit.entries.length} files verified`);
     }
    }
    await Promise.all([loadMember(),loadMember()]);
    const {assembleKitArchive}=await import("@/lib/reviewer-kit-archive");
    signal.throwIfAborted();
    output=assembleKitArchive(selected,await selected.raw.arrayBuffer(),members);
    name=`reviewer-kit-${kit.project}-${kit.kitId}.zip`;
   }else if(entry){
    output=await source.download(current.artifacts.get(entry.artifactId)!,signal);
    name=entry.path.split("/").at(-1)!;
   }
   await refreshReviewerKit(source,selected,signal);
   signal.throwIfAborted();
   if(action==="preview"&&entry){
    const text=await output.text();
    signal.throwIfAborted();
    setPreview({path:entry.path,text});
    setMessage("File preview verified.");
   }else{
    saveFile(output,name);
    setMessage(action==="zip"?"Verified kit saved.":"Verified file saved.");
   }
  }catch{
   if(active.current===controller){
    setFailed(!signal.aborted);
    setMessage(signal.aborted?"Download canceled.":"The verification failed. No file was saved.");
   }
  }finally{
   if(active.current===controller){active.current=undefined;setBusy(false);}
   controller.abort();
  }
 }

 return <>
  <Panel title={kit.title} aside={<Badge>Approved reviewer evidence</Badge>}>
   <div className="panel-body"><p>{kit.purpose}</p><Facts items={[
    ["Package type",usage],["Dataset",datasetTitle],["Selected tasks",kit.scope.taskIds.length],["Selected run summaries",kit.scope.runIds.length],
    ["Trajectory files",kit.entries.filter(entry=>entry.ownerKind==="run").length],["Verified member scope",`${kit.entries.length} files · ${total.toLocaleString()} bytes`],
    ["Use terms",kit.licenseNote],["Manifest SHA-256",<code key="digest">{selected.index.sha256}</code>],
   ]}/><ul>{kit.limitations.map((limitation,i)=><li key={i}>{limitation}</li>)}</ul>
   <div className="related">
    <Link className="button" href={href("/dataset/",{project:kit.project,id:kit.datasetId})}>Open dataset</Link>
    <Link className="button" href={href("/quality/",{project:kit.project,dataset:kit.datasetId})}>Dataset quality report</Link>
    <Link className="button" href={href("/reproduce/",{project:kit.project,env})}>Reproduce locally</Link>
   </div></div>
  </Panel>
  <Panel title="Selected task and run records"><div className="panel-body">
   {selected.tasks.map(task=><Link className="quiet-link" key={task.id} href={href("/task/",{project:kit.project,id:task.id,anatomy:"specification",dataset:kit.datasetId})}>{task.title} <ArrowRight size={14}/></Link>)}
   {selected.runs.map(run=><Link className="quiet-link" key={run.id} href={href("/run/",{project:kit.project,id:run.id})}>{run.title} <ArrowRight size={14}/></Link>)}
   {!selected.tasks.length&&!selected.runs.length&&<p>This kit contains dataset-level evidence.</p>}
  </div></Panel>
  <Panel title="Approved package files">
   <div className="panel-body"><p>The ZIP includes the files listed below, the verified manifest, and SHA-256 checksums.</p>
    <div className="actions">
     <button className="button primary" type="button" disabled={busy} onClick={()=>void perform("zip")}><Download size={15}/> Download kit (.zip)</button>
     <button className="button" type="button" disabled={busy} onClick={()=>void perform("manifest")}>Download manifest</button>
     {busy&&<button className="button" type="button" onClick={()=>active.current?.abort()}>Cancel download</button>}
    </div>
    {message&&<p role={failed?"alert":"status"}>{message}</p>}
   </div>
   <div className="table-wrap" role="region" aria-label="Scrollable kit file table" tabIndex={0}>
    <table aria-label="Approved kit files"><thead><tr><th scope="col">Path</th><th scope="col">Type and owner</th><th scope="col">Bytes</th><th scope="col">SHA-256</th><th scope="col">Actions</th></tr></thead>
     <tbody>{kit.entries.map(entry=><tr key={entry.path}>
      <th scope="row"><code>{entry.path}</code></th><td>{entry.mediaType} · {entry.ownerKind}</td><td>{entry.bytes.toLocaleString()}</td>
      <td><details><summary>Show digest</summary><code>{entry.sha256}</code></details></td>
      <td><div className="actions"><button className="button" type="button" disabled={busy} aria-label={`Download ${entry.path}`} onClick={()=>void perform("file",entry)}>Download</button>
       {entry.bytes<=64_000&&<button className="button" type="button" disabled={busy} aria-label={`Preview ${entry.path}`} onClick={()=>void perform("preview",entry)}>Preview</button>}</div></td>
     </tr>)}</tbody></table>
   </div>
   {preview&&<div className="panel-body"><h3>{preview.path}</h3><pre className="simple-text" tabIndex={0}>{preview.text}</pre></div>}
  </Panel>
  <ReviewReceipt lineage={selected.index.lineage}/>
 </>;
}
