"use client";

import type {RecordMap} from "@/lib/contracts";
import {qualificationLabel} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {Facts,Loading,Panel,Problem} from "./common";

function distribution<T>(rows:readonly T[], category:(row:T)=>string){
 const counts=new Map<string,number>();
 for(const row of rows){
  const label=category(row);
  counts.set(label,(counts.get(label)??0)+1);
 }
 return [...counts].sort(([a,first],[b,second])=>second-first||a.localeCompare(b));
}

export function DatasetComposition({dataset,members}:{dataset:RecordMap["dataset"];members:string[]}){
 const memberIds=[...new Set(members)];
 const supported=memberIds.length<=25;
 const {value,error}=useRecords("task",{project:dataset.project,ids:memberIds,size:25},supported&&memberIds.length>0);
 if(!memberIds.length||dataset.project==="offsec-gym")return null;
 return <Panel title="Dataset composition">
  {!supported?<div className="panel-body"><p>Full-population composition is unavailable for this collection of {memberIds.length.toLocaleString()} linked tasks.</p></div>:
   error?<Problem text={error}/>:!value?<Loading/>:<CompositionResult dataset={dataset} members={memberIds} rows={value.rows}/>}
 </Panel>;
}

function CompositionResult({dataset,members,rows}:{dataset:RecordMap["dataset"];members:string[];rows:RecordMap["task"][]}){
 const ids=new Set(members);
 const tasks=rows.filter(row=>row.project===dataset.project&&ids.has(row.id)&&row.split!=="heldout");
 if(new Set(tasks.map(task=>task.id)).size!==tasks.length||!tasks.length)return <div className="panel-body"><p>Composition is unavailable for the current visible membership.</p></div>;
 const seeds=tasks.flatMap(task=>task.seed===null?[]:[task.seed]);
 const workspaceCounts=tasks.map(task=>task.previewCount??task.previews.length);
 const groups=[
  {label:"Scenario and version",counts:distribution(tasks,task=>task.environment.split(":").at(-1)!.replaceAll("_"," ")+" · "+task.version)},
  {label:"Family",counts:distribution(tasks,task=>task.family.replaceAll("_"," "))},
  {label:"Difficulty",counts:distribution(tasks,task=>task.difficulty??"Unreported")},
  {label:"Split",counts:distribution(tasks,task=>task.split??"Unreported")},
  {label:"Qualification",counts:distribution(tasks,task=>qualificationLabel(task.qa))},
  {label:"Workspace previews per task",counts:distribution(workspaceCounts,String)},
 ];
 return <>
  <div className="panel-body"><p>Measured from {tasks.length.toLocaleString()} visible task records out of {members.length.toLocaleString()} linked IDs. The documented source population may be larger.</p></div>
  <Facts items={[["Distinct seeds",new Set(seeds).size],["Tasks with a recorded seed",seeds.length],
   ["Agent-visible file previews",workspaceCounts.reduce((sum,count)=>sum+count,0)]]}/>
  <div className="table-wrap" tabIndex={0}>
   <table aria-label="Dataset composition">
    <thead><tr><th scope="col">Dimension</th><th scope="col">Category</th><th scope="col">Tasks</th></tr></thead>
    {groups.map(group=><tbody key={group.label}>{group.counts.map(([label,count],index)=><tr key={label}>
     {index===0&&<th scope="rowgroup" rowSpan={group.counts.length}>{group.label}</th>}
     <td>{label}</td><td>{count.toLocaleString()}</td>
    </tr>)}</tbody>)}
   </table>
  </div>
 </>;
}
