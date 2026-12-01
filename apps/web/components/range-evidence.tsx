"use client";

import Link from "next/link";
import type {RecordMap} from "@/lib/contracts";
import {environmentGuide} from "@/lib/environment-guides";
import {rangeMeasurementTable} from "@/lib/range-measurements";
import {href,metricAvailability,metricText,sourceHref} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {Badge,Empty,Loading,Panel,Problem,Provenance} from "./common";

export const rangeDefinitionsId="offsec-range-definitions";
export const rangeMeasurementsId="offsec-study-measurements";
const project="offsec-gym";

export function RangeSamples({selected}:{selected?:string}){
 const {value,error}=useRecords("environment",{project,id:selected,size:25});
 return <Panel title="Documented range examples" aside={<Badge>Public documentation</Badge>}>
  <div className="panel-body"><p>Each record describes a synthetic fixture and what it was designed to measure.</p></div>
  {error?<Problem text={error}/>:!value?<Loading/>:value.rows.length?<div className="table-wrap" tabIndex={0}>
   <table aria-label="Documented range examples">
    <thead><tr><th scope="col">Range definition</th><th scope="col">What it contains</th><th scope="col">What is measured</th><th scope="col">Source</th></tr></thead>
    <tbody>{value.rows.map(row=>{
     const guide=environmentGuide(row)?.scenario;
     return <tr key={row.key}>
      <td><Link className="table-title" href={href("/environment/",{project,env:row.key})}>{row.title}</Link><code className="table-id">{row.id}</code></td>
      <td>{guide?.contents??row.io}</td>
      <td>{guide?.check??row.evaluation}</td>
      <td><Provenance project={project} reference={guide?.source??row.source}>Range source</Provenance></td>
     </tr>;
    })}</tbody>
   </table>
  </div>:<Empty title="No matching range definitions" text="Open the range registry to browse the documented fixtures." back={href("/dataset/",{project,id:rangeDefinitionsId})}/>}
 </Panel>;
}

export function PublishedRangeMeasurements({study,query="",view}:{study?:string;query?:string;view:"runs"|"dataset"}){
 const {value,error}=useRecords("study",{project,id:study,size:50});
 const {value:catalog}=useRecords("project",{project,size:1});
 const revision=catalog?.rows[0]?.sha;
 const rows=value?.rows.filter(s=>s.evidence==="Public aggregate"&&s.metrics.length)??[];
 const search=query.trim().toLowerCase();
 const matched=rows.map(s=>{
  const table=rangeMeasurementTable(s,revision);
  const metrics=[...s.metrics.map(metric=>({metric,ref:s.source})),...(table?.rows.map(metric=>({metric,ref:table.source}))??[])];
  return {study:s,metrics:metrics.filter(({metric:m})=>!search||[s.id,s.title,m.group,m.label].some(text=>text.toLowerCase().includes(search)))};
 }).filter(s=>s.metrics.length);
 const count=matched.reduce((n,s)=>n+s.metrics.length,0);
 return <Panel title={view==="runs"?"Published run cohorts":"Published measurements"} aside={value?<Badge>{count} measurements</Badge>:undefined}>
  <div className="panel-body"><p>Each row is a measurement for a reported study condition. The source report defines its population, scoring method and limitations.</p>
   {view==="runs"&&<Link className="quiet-link" href={href("/dataset/",{project,id:rangeMeasurementsId,study})}>Open measurements dataset</Link>}
  </div>
  {error?<Problem text={error}/>:!value?<Loading/>:matched.length?<div className="table-wrap" tabIndex={0}>
   <table aria-label="OffSecGym published measurements"><thead><tr>{["Study","Condition","Measurement","Result","Population","Source"].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
   {matched.map(({study:s,metrics})=><tbody key={s.id}>{metrics.map(({metric:m,ref},i)=><tr key={i}>
    <td><Link className="table-title" href={href("/experiment/",{project,id:s.id})}>{s.id}</Link><small className="table-id">{s.title}</small></td>
    <td>{m.group}</td><td>{m.label}</td><td>{m.value===null?metricAvailability(m):metricText(m.value,m.unit)}{m.value!==null&&m.unit!=="fraction"&&<small className="table-id">{m.unit}</small>}</td><td>{population(m)}</td>
    <td>{revision&&<a className="quiet-link" href={sourceHref(project,revision,ref)} target="_blank" rel="noreferrer">Report</a>}</td>
   </tr>)}</tbody>)}
   </table>
  </div>:<Empty title="No published measurements match" text="Clear the search or choose a different study."/>}
 </Panel>;
}

function population(metric:RecordMap["study"]["metrics"][number]){
 if(metric.numerator!==null&&metric.denominator!==null)return metric.numerator.toLocaleString()+" / "+metric.denominator.toLocaleString();
 if(metric.denominator!==null&&metric.denominator>0)return "n = "+metric.denominator.toLocaleString();
 return metric.value===null?"No applicable denominator":"See study protocol";
}
