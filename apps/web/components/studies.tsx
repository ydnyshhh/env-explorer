"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import {ArrowRight,ArrowUpDown} from "lucide-react";
import {studyEvidence,type RecordMap,type Slug} from "@/lib/contracts";
import {useCollectionProjects} from "@/lib/collection-projects";
import {href,labels,metricAvailability,metricText,pageNumber} from "@/lib/routing";
import {dateParam,studyCsv} from "@/lib/research-analysis";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {usePageRecovery} from "@/lib/use-page-recovery";
import {Badge,Empty,Facts,Heading,Loading,LocalReceipt,Pager,Panel,Problem,Provenance,ReviewReceipt} from "./common";
import {ProjectNav} from "./project-nav";
import {rangeMeasurementsId} from "./range-evidence";
import {StudyEvidenceContext} from "./study-evidence-context";
import {useUrl} from "@/lib/use-url";
const Charts=dynamic(()=>import("./study-charts"),{ssr:false,loading:Loading});

function evidenceLabel(value:RecordMap["study"]["evidence"],reviewer:boolean,offline:boolean){
 if(value!=="Approved aggregate"||reviewer)return value;
 return offline?"Offline aggregate":"Reviewer projection";
}
export function Experiments({project}:{project?:Slug}){
 const {access,offline}=useResearch();
 const projects=useCollectionProjects();
 const selectedProject=project&&projects.includes(project)?project:"";
 const {params,change}=useUrl(),page=pageNumber(params.get("page"));
 const requestedSort=params.get("sort"),sort=requestedSort==="title"||requestedSort==="date"?requestedSort:"id";
 const desc=params.get("order")==="desc";
 const evidence=studyEvidence.safeParse(params.get("evidence")).data;
 const dateScope=params.get("date");
 const data=useRecords("study",{project,evidence,q:params.get("q")??undefined,page,size:25,sort,desc,
  dateAvailable:dateScope==="dated"?true:dateScope==="missing"?false:undefined,
  dateFrom:dateScope==="missing"?undefined:dateParam(params.get("from")),dateThrough:dateScope==="missing"?undefined:dateParam(params.get("through"))});
 usePageRecovery(data.value?.count,page,25);
 const rows=data.value?.rows??[];
 const sortable=[["id","Study ID"],["title","Study"],["date","Report date"]] as const;
 return <><Heading title="Experiments" description="Browse documented protocols, reported outcomes and evaluation limits."/>
 {project&&<ProjectNav project={project} selected="experiments"/>}
 <Panel title="Research studies">
 <form className="filters" key={params.toString()} onSubmit={e=>{
  e.preventDefault();const f=new FormData(e.currentTarget),missing=f.get("date")==="missing";
  change({q:String(f.get("q")??"").trim(),project:String(f.get("project")??""),evidence:String(f.get("evidence")??""),
   date:String(f.get("date")??""),from:missing?null:String(f.get("from")??""),through:missing?null:String(f.get("through")??""),page:null});
 }}>
 <label>Search<input name="q" type="search" defaultValue={params.get("q")??""} maxLength={80} placeholder="Study ID or title"/></label>
 <label>Project<select key={selectedProject} name="project" defaultValue={selectedProject}><option value="">All projects</option>{projects.map(p=><option value={p} key={p}>{labels[p]}</option>)}</select></label>
 <label>Evidence<select name="evidence" defaultValue={evidence??""}><option value="">All evidence types</option>{studyEvidence.options.map(s=><option key={s} value={s}>{evidenceLabel(s,access==="authorized",offline)}</option>)}</select></label>
 <label>Date availability<select name="date" defaultValue={dateScope??""}><option value="">All report dates</option><option value="dated">Dated reports</option><option value="missing">Date unreported</option></select></label>
 <label>Report date from<input type="date" name="from" defaultValue={dateParam(params.get("from"))}/></label>
 <label>Report date through<input type="date" name="through" defaultValue={dateParam(params.get("through"))}/></label>
 <button className="button">Apply filters</button><Link className="button" href={href("/experiments/",{project})}>Reset</Link></form>
 {data.error?<Problem text={data.error}/>:!data.value?<Loading/>:rows.length?<div className="table-wrap" tabIndex={0}>
 <table aria-label="Research studies"><thead><tr>{sortable.map(([key,label])=><th scope="col" key={key} aria-sort={sort===key?desc?"descending":"ascending":undefined}>
 <button onClick={()=>change({sort:key,order:sort===key&&!desc?"desc":"asc",page:null})}>{label}<ArrowUpDown size={13}/></button></th>)}
 <th scope="col">Model or fixture</th><th scope="col">Outcome</th><th scope="col">Evidence</th></tr></thead>
 <tbody>{rows.map(s=><tr key={s.project+"/"+s.id}><td><code>{s.id}</code></td><td><Link href={href("/experiment/",{project:s.project,id:s.id})}>{s.title}</Link><br/>{labels[s.project]}</td>
 <td>{s.date??"Not reported"}</td><td>{s.model??"Not reported"}</td><td>{s.summary}</td><td><Badge>{evidenceLabel(s.evidence,access==="authorized",offline)}</Badge></td></tr>)}</tbody></table></div>:<Empty title="No studies match these filters"/>}
 {data.value&&<Pager page={page} size={25} count={data.value.count} onPage={p=>change({page:p})}/>}</Panel></>;
}

export function StudyDetail({project,id}:{project?:Slug;id:string|null}){
 const {access,offline}=useResearch();
 const data=useRecords("study",{project,id:id??undefined,size:2},!!id);
 if(!id)return <Empty title="Study unavailable" back="/experiments/"/>;
 if(data.error)return <Problem text={data.error}/>;
 if(!data.value)return <Loading/>;
 const s=data.value.rows[0];
 if(data.value.count!==1||!s)return <Empty title="Study unavailable" back="/experiments/"/>;
 return <><Heading title={s.title} description={s.summary} eyebrow={labels[s.project]+" · "+s.id} aside={<Badge>{evidenceLabel(s.evidence,access==="authorized",offline)}</Badge>}/>
 <ProjectNav project={s.project} selected="experiments"/>
 <div className="overview-grid"><Panel title="Study protocol"><div className="panel-body"><p>{s.protocol}</p><Facts items={[["Model or fixture",s.model],["Report date",s.date],[s.lineage?"Documentation":"Source report",<Provenance key="ref" project={s.project} reference={s.source}/>]]}/></div></Panel><Panel title="Interpretation and limits"><div className="panel-body"><p>{s.limits}</p></div></Panel></div>
 {!!s.metrics.length&&<><Charts study={s}/><MetricTable study={s}/></>}
 <StudyEvidenceContext study={s}/>
 {s.project==="offsec-gym"&&<div className="related"><Link className="button" href={href("/dataset/",{project:s.project,id:rangeMeasurementsId,study:s.id})}>Open published measurement rows <ArrowRight size={14}/></Link></div>}
 <Runs study={s}/><LocalReceipt kind="study" project={s.project} id={s.id}/><ReviewReceipt lineage={s.lineage}/></>;
}
function MetricTable({study}:{study:RecordMap["study"]}){
 const {value}=useRecords("project",{project:study.project,size:1});
 function exportCSV(){
  const bytes=studyCsv(study,value?.rows[0]?.sha);
  const url=URL.createObjectURL(new Blob([bytes],{type:"text/csv;charset=utf-8"}));
  const anchor=document.createElement("a");
  anchor.href=url;anchor.download=study.id.replace(/[^\w.-]/g,"-")+"-metrics.csv";
  anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const columns=["Condition","Metric","Value","Unit","Numerator","Denominator or n","Availability"];
 return <Panel title="Reported measurements" aside={<button className="button" onClick={exportCSV}>Export metric CSV</button>}><div className="table-wrap" tabIndex={0}>
 <table aria-label="Exact reported measurements"><thead><tr>{columns.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
 <tbody>{study.metrics.map((m,i)=><tr key={i}><td>{m.group}</td><td>{m.label}</td><td title={m.value===null?undefined:String(m.value)}>{m.value===null?metricAvailability(m):metricText(m.value,m.unit)}</td><td>{m.unit}</td><td>{m.numerator??"—"}</td><td>{m.denominator??"—"}</td><td>{metricAvailability(m)}</td></tr>)}</tbody>
 </table></div></Panel>;
}
function Runs({study}:{study:RecordMap["study"]}){
 const {access,localResearch,offline}=useResearch();
 const {params,change}=useUrl(),page=pageNumber(params.get("runs"));
 const data=useRecords("run",{project:study.project,parent:study.id,page,size:25});
 usePageRecovery(data.value?.count,page,25,"runs");
 const title=access==="authorized"?"Reviewer run records":offline?"Runs from the offline export":localResearch?"Local run records":"Recorded runs";
 return <Panel title={title}>{data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<div className="research-list">{data.value.rows.map(r=><Link className="study-row" href={href("/run/",{project:r.project,id:r.id})} key={r.id}><span><strong>{r.title}</strong> · <code>{r.id}</code> · {r.status}</span><ArrowRight size={15}/></Link>)}</div>:<Empty title="No recorded runs available" text="The current evidence consists of the documented study and any reported measurements above."/>}{data.value&&data.value.count>25&&<Pager page={page} size={25} count={data.value.count} onPage={p=>change({runs:p})}/>}</Panel>;
}
