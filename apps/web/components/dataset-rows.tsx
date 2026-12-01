"use client";

import Link from "next/link";
import {useRef} from "react";
import {ArrowRight,Search} from "lucide-react";
import type {RecordMap} from "@/lib/contracts";
import {LocalDataSource} from "@/lib/data";
import {href,pageNumber,qualificationLabel} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Loading,Pager,Panel,Problem,Provenance} from "./common";
import {TechnicalBlock} from "./technical";

export function DatasetRows({dataset,fallback}:{dataset:RecordMap["dataset"];fallback?:{id:string;title:string}}){
 const {source,access}=useResearch();
 const {params,change}=useUrl();
 const project=dataset.project;
 const details=useRef<HTMLElement>(null);
 const ids=source instanceof LocalDataSource?source.datasetTaskIds(dataset):dataset.taskIds??[];
 const page=pageNumber(params.get("page")),q=params.get("q")??"",size=25;
 const records=useRecords("task",{project,ids,q,page,size},ids.length>0);
 const first=records.value?.rows[0]?.id;
 const selectedId=params.get("row")??first;
 const selected=useRecords("task",{project,id:selectedId,size:1},!!selectedId&&ids.includes(selectedId));
 const task=selected.value?.rows[0];
 function selectRow(id:string){
  change({row:id});
  if(window.matchMedia("(max-width: 900px)").matches)details.current?.focus();
 }
 return <Panel title="Dataset rows" aside={dataset.lineage?<Badge>{ids.length.toLocaleString()} {access==="authorized"?"approved subset rows":"offline subset rows"}</Badge>:ids.length?<Badge>{ids.length.toLocaleString()} linked task records</Badge>:undefined}>
  {!ids.length?<div className="panel-body">
   <p>This profile describes the source population. The selected collection has no task rows attached to this profile.</p>
   {fallback&&<Link className="button" href={href("/dataset/",{project,id:fallback.id})}>{fallback.title} <ArrowRight size={14}/></Link>}
  </div>:<>
   <details className="dataset-fields">
    <summary>Dataset row fields</summary>
    <Facts items={[
     ["Task","The dataset’s reference to an accessible task record."],
     ["Family","The scenario group defined by the environment source."],
     ["Instance","The recorded split, profile, seed, difficulty and condition when present."],
     ["Qualification","The task’s recorded quality check status."],
    ]}/>
   </details>
   <form className="filters" key={q} onSubmit={e=>{e.preventDefault();change({q:String(new FormData(e.currentTarget).get("q")??"").trim(),page:null,row:null});}}>
    <label>Search dataset<input type="search" name="q" defaultValue={q} maxLength={80} placeholder="Task title, ID or family"/></label>
    <button className="button" type="submit"><Search size={14}/> Search rows</button>
   </form>
   {records.error?<Problem text={records.error}/>:!records.value?<Loading/>:records.value.rows.length?
    <div className="dataset-grid">
     <div className="table-wrap" tabIndex={0}><table aria-label="Dataset rows">
      <thead><tr><th scope="col">Task</th><th scope="col">Family</th><th scope="col">Instance</th></tr></thead>
      <tbody>{records.value.rows.map(row=><tr key={row.id} data-selected={selectedId===row.id}>
       <td><button className="dataset-row-select" aria-pressed={selectedId===row.id} onClick={()=>selectRow(row.id)}>{row.title}</button><code className="table-id" title={row.id}>{row.id}</code></td>
       <td>{row.family.replaceAll("_"," ")}</td>
       <td>{[row.split,row.profile,row.seed===null?null:"Seed "+row.seed,row.difficulty===null?null:"Difficulty "+row.difficulty,row.variant].filter(Boolean).join(" · ")||row.version}</td>
      </tr>)}</tbody>
     </table></div>
     <aside ref={details} className="dataset-inspector" aria-label="Dataset row details" tabIndex={-1}>
      {selected.error?<Problem text={selected.error}/>:task?<>
       <h3>{task.title}</h3><Facts items={[["Task ID",<code key="id">{task.id}</code>],["Version",task.version],["Split",task.split],["Profile",task.profile],["Seed",task.seed],["Difficulty",task.difficulty],["Condition",task.variant],["Qualification",qualificationLabel(task.qa)]]}/>
       <Link className="button" href={href("/task/",{project,id:task.id,dataset:dataset.id})}>Open full task <ArrowRight size={14}/></Link>
       {task.prompt&&<><h4>Agent-visible instructions</h4><TechnicalBlock value={task.prompt} label="dataset row instructions"/></>}
       {task.observation&&<><h4>Initial observation</h4><TechnicalBlock value={task.observation} label="dataset row observation"/></>}
      </>:selectedId&&ids.includes(selectedId)?selected.value?<p>The current collection has no record for this row.</p>:<Loading/>:<p>Select a row to see its contents.</p>}
     </aside>
    </div>:<Empty title="No matching dataset rows" text="Search a different title, task ID or family."/>}
   {records.value&&<Pager page={page} count={records.value.count} size={size} onPage={p=>change({page:p,row:null})}/>}
  </>}
 </Panel>;
}

const splitDefinitions=[
 ["Train","Training and reinforcement-learning rollouts","1–3","0–79"],
 ["Validation","Prompt, harness and reward tuning","2–4","80–89"],
 ["Test","Final reported benchmark","3–5","90–99"],
 ["Held-out","Scenario-level generalization","3–5","100–119"],
];

export function DocumentedDatasetScope({dataset}:{dataset:RecordMap["dataset"]}){
 const project=dataset.project;
 const splitPolicy=project==="synthetic-workspace-gym"&&dataset.id==="swg-splits";
 const policyPack=project==="policy-shift"&&["policyshift-v1","policyshift-procedural-v2"].includes(dataset.id);
 const rewardPack=project==="rewardhack-gym"&&dataset.id==="enterprise-preview-v2";
 const {value,error}=useRecords("environment",{project,version:policyPack?dataset.id:undefined,size:100},policyPack||rewardPack);
 if(splitPolicy)return <Panel title="Documented split policy" aside={<Provenance project={project} reference={{path:dataset.source.path,start:320}}>Split specification</Provenance>}>
  <div className="table-wrap" tabIndex={0}><table aria-label="Documented split policy">
   <thead><tr>{["Split","Purpose","Default difficulties","Default seeds"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
   <tbody>{splitDefinitions.map(([split,purpose,difficulties,seeds])=><tr key={split}><th scope="row">{split}</th><td>{purpose}</td><td>{difficulties}</td><td>{seeds}</td></tr>)}</tbody>
  </table></div>
 </Panel>;
 if(!policyPack&&!rewardPack)return null;
 const rows=value?.rows.filter(row=>!rewardPack||row.track==="Enterprise workflows");
 return <Panel title="Documented pack inventory" aside={<Badge>Scenario definitions</Badge>}>
  <div className="panel-body"><p>These rows describe scenario contracts included in the source pack. Task instances are listed separately when the collection provides them.</p></div>
  {error?<Problem text={error}/>:!rows?<Loading/>:rows.length?<div className="table-wrap" tabIndex={0}><table aria-label="Documented pack inventory">
   <thead><tr><th scope="col">Scenario</th><th scope="col">Family</th><th scope="col">Version</th></tr></thead>
   <tbody>{rows.map(row=><tr key={row.key}><td><Link className="table-title" href={href("/environment/",{project,env:row.key})}>{row.title}</Link><code className="table-id">{row.id}</code></td><td>{row.family.replaceAll("_"," ")}</td><td>{row.version}</td></tr>)}</tbody>
  </table></div>:<Empty title="No scenario definitions in this collection"/>}
 </Panel>;
}
