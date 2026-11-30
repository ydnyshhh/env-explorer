"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import {ArrowRight,ArrowUpDown} from "lucide-react";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {href,labels,metricText,pageNumber} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {Badge,Empty,Facts,Heading,Loading,LocalReceipt,Pager,Panel,Problem,Provenance,ReviewReceipt} from "./common";
import {ProjectNav} from "./catalog";
import {rangeMeasurementsId} from "./range-evidence";
import {useUrl} from "@/lib/use-url";
const Charts=dynamic(()=>import("./study-charts"),{ssr:false,loading:Loading});

export function Experiments({project}:{project?:Slug}){
 const {params,change}=useUrl(),page=pageNumber(params.get("page"));
 const sort=params.get("sort"),desc=params.get("order")==="desc";
 const data=useRecords("study",{project,q:params.get("q")??undefined,page,size:25,sort:sort==="title"?"title":"id",desc});
 const evidence=params.get("evidence");
 const rows=(data.value?.rows??[]).filter(s=>!evidence||s.evidence===evidence);
 const showDate=rows.some(s=>s.date);
 const showModel=rows.some(s=>s.model);
 const sortable=[["id","Study ID"],["title","Study"],...(showDate?[["date","Report date"]]:[])];
 if(sort==="date")rows.sort((a,b)=>{if(!a.date||!b.date)return a.date?-1:b.date?1:0;return (desc?-1:1)*a.date.localeCompare(b.date);});
 return <><Heading title="Experiments" description="Browse documented protocols, reported outcomes and evaluation limits."/>
 {project&&<ProjectNav project={project} selected="experiments"/>}
 <Panel title="Research studies"><form className="filters" key={params.toString()} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);change({q:String(f.get("q")??"").trim(),project:String(f.get("project")??""),evidence:String(f.get("evidence")??""),page:null});}}>
 <label>Search<input name="q" type="search" defaultValue={params.get("q")??""} maxLength={80} placeholder="Study ID or title"/></label>
 <label>Project<select name="project" defaultValue={project??""}><option value="">All projects</option>{slugs.map(p=><option value={p} key={p}>{labels[p]}</option>)}</select></label>
 <label>Evidence on this page<select name="evidence" defaultValue={evidence??""}><option value="">All evidence types</option>{["Public aggregate","Scripted fixture","Documented QA","Approved aggregate","Local evidence"].map(s=><option key={s}>{s}</option>)}</select></label>
 <button className="button">Apply filters</button><Link className="button" href={href("/experiments/",{project})}>Reset</Link></form>
 {data.error?<Problem text={data.error}/>:!data.value?<Loading/>:rows.length?<div className="table-wrap" tabIndex={0}><table><thead><tr>{sortable.map(([key,label])=><th scope="col" key={key} aria-sort={sort===key?desc?"descending":"ascending":undefined}><button onClick={()=>change({sort:key,order:sort===key&&!desc?"desc":"asc",page:null})}>{label}<ArrowUpDown size={13}/></button></th>)}{showModel&&<th scope="col">Model or fixture</th>}<th scope="col">Outcome</th><th scope="col">Evidence</th></tr></thead><tbody>{rows.map(s=><tr key={s.project+"/"+s.id}><td><code>{s.id}</code></td><td><Link href={href("/experiment/",{project:s.project,id:s.id})}>{s.title}</Link><br/>{labels[s.project]}</td>{showDate&&<td>{s.date}</td>}{showModel&&<td>{s.model}</td>}<td>{s.summary}</td><td><Badge>{s.evidence}</Badge></td></tr>)}</tbody></table></div>:<Empty title="No studies match these filters"/>}
 {data.value&&<Pager page={page} size={25} count={data.value.count} onPage={p=>change({page:p})}/>}</Panel></>;
}

export function StudyDetail({project,id}:{project?:Slug;id:string|null}){
 const data=useRecords("study",{project,id:id??undefined,size:2},!!id);
 if(!id)return <Empty title="Study unavailable" back="/experiments/"/>;
 if(data.error)return <Problem text={data.error}/>;
 if(!data.value)return <Loading/>;
 const s=data.value.rows[0];
 if(data.value.count!==1||!s)return <Empty title="Study unavailable" back="/experiments/"/>;
 return <><Heading title={s.title} description={s.summary} eyebrow={labels[s.project]+" · "+s.id} aside={<Badge>{s.evidence}</Badge>}/>
 <ProjectNav project={s.project} selected="experiments"/>
 <div className="overview-grid"><Panel title="Study protocol"><div className="panel-body"><p>{s.protocol}</p><Facts items={[["Model or fixture",s.model],["Report date",s.date],[s.lineage?"Documentation":"Source report",<Provenance key="ref" project={s.project} reference={s.source}/>]]}/></div></Panel><Panel title="Interpretation and limits"><div className="panel-body"><p>{s.limits}</p></div></Panel></div>
 {!!s.metrics.length&&<><Charts study={s}/><MetricTable study={s}/></>}
 {s.project==="offsec-gym"&&<div className="related"><Link className="button" href={href("/dataset/",{project:s.project,id:rangeMeasurementsId,study:s.id})}>Open published measurement rows <ArrowRight size={14}/></Link></div>}
 <Runs study={s}/><LocalReceipt kind="study" project={s.project} id={s.id}/><ReviewReceipt lineage={s.lineage}/></>;
}
function MetricTable({study}:{study:RecordMap["study"]}){
 function exportCSV(){
  const cells=(x:unknown)=>{const v=String(x??"");return '"'+(/^[=+@\t\r-]/.test(v)&&typeof x==="string"?"'":"")+v.replaceAll('"','""')+'"';};
  const rows=[["Condition","Metric","Value","Unit","Numerator","Denominator or n","Availability"],...study.metrics.map(m=>[m.group,m.label,m.value,m.unit,m.numerator,m.denominator,m.value===null?m.missingReason??"Not applicable":"Reported"])];
  const u=URL.createObjectURL(new Blob([rows.map(r=>r.map(cells).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const anchor=document.createElement("a");anchor.href=u;anchor.download=study.id.replace(/[^\w.-]/g,"-")+"-metrics.csv";anchor.click();window.setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 return <Panel title="Reported measurements" aside={<button className="button" onClick={exportCSV}>Export metric CSV</button>}><div className="table-wrap" tabIndex={0}><table aria-label="Exact reported measurements"><thead><tr>{["Condition","Metric","Value","Unit","Numerator","Denominator or n"].map(t=><th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{study.metrics.map((m,i)=><tr key={i}><td>{m.group}</td><td>{m.label}</td><td>{m.value===null?m.missingReason??"Not applicable":metricText(m.value,m.unit)}</td><td>{m.unit}</td><td>{m.numerator??"—"}</td><td>{m.denominator??"—"}</td></tr>)}</tbody></table></div></Panel>;
}
function Runs({study}:{study:RecordMap["study"]}){
 const {params,change}=useUrl(),page=pageNumber(params.get("runs"));
 const data=useRecords("run",{project:study.project,parent:study.id,page,size:25});
 return <Panel title="Approved recorded runs">{data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<div className="research-list">{data.value.rows.map(r=><Link className="study-row" href={href("/run/",{project:r.project,id:r.id})} key={r.id}><span><strong>{r.title}</strong> · <code>{r.id}</code> · {r.status}</span><ArrowRight size={15}/></Link>)}</div>:<Empty title="No recorded runs available" text="The current evidence consists of the documented study and any reported measurements above."/>}{data.value&&data.value.count>25&&<Pager page={page} size={25} count={data.value.count} onPage={p=>change({runs:p})}/>}</Panel>;
}
