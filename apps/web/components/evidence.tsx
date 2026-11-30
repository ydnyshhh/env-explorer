"use client";
import {useEffect,useMemo,useState,type FormEvent} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {createColumnHelper,flexRender,getCoreRowModel,useReactTable} from "@tanstack/react-table";
import {Activity,ArrowDown,ArrowRight,ArrowUp,ChevronLeft,ChevronRight,Download,FileText,Filter,Pause,Play,Search} from "lucide-react";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {LocalDataSource} from "@/lib/data";
import {href,labels,matchesTriplet,metricText,pageNumber,reviewerCollectionTitle} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useLocalTrace} from "@/lib/use-local-trace";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,LocalReceipt,Pager,Panel,Problem,Provenance,ReviewReceipt,Status} from "./common";
import {CopyButton,InspectorSplitter,TechnicalBlock,useInspectorWidth} from "./technical";
import {ProjectNav} from "./catalog";
import {DatasetRows,DocumentedDatasetScope} from "./dataset-rows";
import {PublishedRangeMeasurements,RangeSamples,rangeDefinitionsId,rangeMeasurementsId} from "./range-evidence";

const CodePreview=dynamic(()=>import("./monaco-preview"),{ssr:false,loading:Loading});
type Task=RecordMap["task"];
function SubmitFilters({path,project,children}:{path:string;project?:Slug;children?:React.ReactNode}){
 const {params,change}=useUrl();
 function filter(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const values=Object.fromEntries(new FormData(e.currentTarget).entries());
  if(String(values.project??"")!==(project??"")){
   values.env="";
   values.family="";
   values.version="";
   values.study="";
  }
  change({...Object.fromEntries(Object.entries(values).map(([k,v])=>[k,String(v).trim()||null])),page:null});
 }
 return <form className="filters" onSubmit={filter} key={params.toString()}>
 <label>Search<input name="q" type="search" maxLength={80} defaultValue={params.get("q")??""} placeholder="Identifier or title"/></label>
 <label>Project<select name="project" defaultValue={project??""}><option value="">All projects</option>{slugs.map(p=><option key={p} value={p}>{labels[p]}</option>)}</select></label>
 {children}<button className="button" type="submit"><Search size={14}/> Apply filters</button>
 <Link className="button" href={href(path,{project})}>Reset</Link>
 </form>;
}
function EnvironmentFilter({id,rows}:{id?:string;rows?:RecordMap["environment"][]}){
 return <label>Environment<select name="env" key={rows?"ready":"loading"} defaultValue={id??""}>
  <option value="">All environments</option>
  {id&&!rows?.some(item=>item.key===id)&&<option value={id}>{rows?"Selected environment outside this collection":"Selected environment"}</option>}
  {rows?.map(item=><option key={item.key} value={item.key}>{item.title} · {item.version}</option>)}
 </select></label>;
}
export function Samples({project}:{project?:Slug}){
 const {localResearch}=useResearch();
 const {params,change}=useUrl();
 const env=params.get("env")??undefined,family=params.get("family")??undefined,split=params.get("split")??undefined;
 const sort=params.get("sort")==="title"?"title":"id",desc=params.get("order")==="desc";
 const size=params.get("size")==="50"?50:25,page=pageNumber(params.get("page"));
 const catalog=useRecords("environment",{project,size:100},!!project);
 const families=[...new Set(catalog.value?.rows.map(e=>e.family))].sort();
 const data=useRecords("task",{project,environment:env,family,split,version:params.get("version")??undefined,status:params.get("qa")??undefined,q:params.get("q")??undefined,page,size,sort,desc},project!=="offsec-gym");
 const selected=catalog.value?.rows.find(e=>e.key===env);
 if(project==="offsec-gym")return <>
  <Heading title="OffSecGym samples" description="Browse source-backed examples of the three synthetic range definitions."/>
  <ProjectNav project={project} selected="samples"/>
  <RangeSamples selected={env}/>
  <div className="related"><Link className="button" href={href("/dataset/",{project,id:rangeDefinitionsId})}>Range definitions dataset</Link><Link className="button" href={href("/runs/",{project})}>Published run cohorts</Link></div>
 </>;
 return <><Heading title="Task samples" description="Inspect agent-facing tasks, environment inputs and linked executions." aside={localResearch?<Badge>Local evidence available</Badge>:undefined}/>
 {project&&<ProjectNav project={project} selected="samples"/>}
 <Panel title="Sample explorer" aside={<Filter size={16}/>}>
 <SubmitFilters path="/samples/" project={project}>
 {project&&<EnvironmentFilter id={env} rows={catalog.value?.rows}/>}
 {project&&<label>Family<select name="family" defaultValue={family??""}><option value="">All families</option>{families.map(f=><option key={f} value={f}>{f.replaceAll("_"," ")}</option>)}</select></label>}
 <label>Split<select name="split" defaultValue={split??""}><option value="">All splits</option>{["development","train","validation","test","showcase"].map(x=><option key={x}>{x}</option>)}</select></label>
 {project&&<label>Version<select name="version" defaultValue={params.get("version")??""}><option value="">All versions</option>{[...new Set(catalog.value?.rows.map(e=>e.version))].sort().map(v=><option key={v}>{v}</option>)}</select></label>}
 <label>QA state<select name="qa" defaultValue={params.get("qa")??""}><option value="">All states</option>{["pass","fail","pending","not_evaluated","not_applicable"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Page size<select name="size" defaultValue={size}><option>25</option><option>50</option></select></label>
 </SubmitFilters>
 {data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<TaskTable rows={data.value.rows} sort={sort} desc={desc} onSort={key=>change({sort:key,order:sort===key&&!desc?"desc":"asc",page:null})}/>:<Empty title={localResearch?"No task samples found":"No approved task samples"} text={selected?"The selected evidence has no task sample for this scenario and these filters. Its environment profile describes the documented task contract.":"No samples match these filters. Study results and environment definitions are available in the project."}/>}
 {data.value&&<Pager page={page} count={data.value.count} size={size} onPage={p=>change({page:p})}/>}
 </Panel>{selected&&project&&<div className="related"><Link className="button" href={href("/environment/",{project,env})}>Environment profile</Link><Link className="button" href={href("/internals/",{project,env})}>Scenario internals</Link></div>}</>;
}
const column=createColumnHelper<Task>();
function TaskTable({rows,onSort,sort,desc}:{rows:Task[];onSort:(s:"id"|"title")=>void;sort:"id"|"title";desc:boolean}){
 const columns=useMemo(()=>[
  column.accessor("title",{header:"Task",cell:({row})=><Link className="table-title" href={href("/task/",{project:row.original.project,id:row.original.id})}>{row.original.title}</Link>}),
  column.accessor("id",{header:"Task ID",cell:({row})=><Link className="table-id" title={row.original.id} href={href("/task/",{project:row.original.project,id:row.original.id})}><code>{row.original.id}</code></Link>}),
  column.accessor("project",{header:"Project",cell:c=>labels[c.getValue()]}),
  column.accessor("family",{header:"Family"}),column.accessor("version",{header:"Version"}),
  ...(rows.some(r=>r.seed!==null)?[column.accessor("seed",{header:"Seed"})]:[]),
  ...(rows.some(r=>r.difficulty!==null)?[column.accessor("difficulty",{header:"Difficulty"})]:[]),
  ...(rows.some(r=>r.split!==null)?[column.accessor("split",{header:"Split"})]:[]),
  ...(rows.some(r=>r.variant!==null)?[column.accessor("variant",{header:"Variant"})]:[]),
  column.accessor("qa",{header:"QA",cell:cell=><Status value={cell.getValue()}/>}),column.display({id:"evidence",header:"Evidence",cell:({row})=>(row.original.previewCount??row.original.previews.length)?"Workspace files":"Task prompt"}),
 ],[rows]);
 const table=useReactTable({data:rows,columns,getCoreRowModel:getCoreRowModel(),manualSorting:true,manualPagination:true});
 return <div className="table-wrap" tabIndex={0}><table aria-label="Task samples"><thead>{table.getHeaderGroups().map(g=><tr key={g.id}>{g.headers.map(h=>{
 const col=h.column.id,sortable=col==="id"||col==="title",value=flexRender(h.column.columnDef.header,h.getContext());
 return <th key={h.id} scope="col" aria-sort={sortable&&sort===col?desc?"descending":"ascending":undefined}>{sortable?<button onClick={()=>onSort(col)}>{value}{sort===col?(desc?<ArrowDown size={13}/>:<ArrowUp size={13}/>):null}</button>:value}</th>;})}</tr>)}</thead><tbody>{table.getRowModel().rows.map(r=><tr key={r.id}>{r.getVisibleCells().map(c=><td key={c.id}>{flexRender(c.column.columnDef.cell,c.getContext())??"—"}</td>)}</tr>)}</tbody></table></div>;
}
export function TaskDetail({project,id}:{project?:Slug;id:string|null}){
 const {localResearch}=useResearch();
 const result=useRecords("task",{project,id:id??undefined,size:2},!!id);
 if(!id)return <Empty title="Task unavailable" back="/samples/"/>;
 if(result.error)return <Problem text={result.error}/>;
 if(!result.value)return <Loading/>;
 const [row]=result.value.rows;
 if(!row||result.value.count!==1)return <Empty title="Task unavailable" back="/samples/"/>;
 return <><Heading title={row.title} description={row.id} eyebrow={labels[row.project]} aside={<CopyButton label="task ID" value={row.id}/>}/>
 <ProjectNav project={row.project} selected="samples"/>
 <Panel title="Task record" aside={<Badge>{localResearch?"Local sample":"Approved sample"}</Badge>}><Facts items={[["Source task",<code key="id">{row.id}</code>],["Environment",<EnvironmentLink key="env" project={row.project} id={row.environment}/>],["Version",row.version],["Seed",row.seed],["Difficulty",row.difficulty],["Split",row.split],["Variant",row.variant],["QA",row.qa.replaceAll("_"," ")],["Documentation",<Provenance key="s" project={row.project} reference={row.source}/>]]}/></Panel>
 {row.prompt&&<Panel title="Agent-visible instructions"><div className="panel-body"><TechnicalBlock value={row.prompt} label="instructions"/></div></Panel>}
 {row.observation&&<Panel title="Initial observation"><div className="panel-body"><TechnicalBlock value={row.observation} label="initial observation"/></div></Panel>}
 <Panel title="Evaluation overview"><div className="panel-body"><p>{row.evaluation}</p></div></Panel>
 {row.previews.length>0?<FilePreview key={row.id} files={row.previews}/>:<Panel title="Workspace access"><div className="panel-body"><p>This task record includes instructions and task metadata. Its source projection supplies no separate workspace files.</p><Link className="quiet-link" href={href("/internals/",{project:row.project,env:row.environment})}>See the documented workspace structure <ArrowRight size={14}/></Link></div></Panel>}
 {!!row.artifactIds.length&&<ArtifactList project={row.project} ids={row.artifactIds}/>}
 <TaskRuns task={row}/>
 {row.project==="policy-shift"&&row.group&&<div><Link className="button" href={href("/compare/",{project:row.project,group:row.group,version:row.version})}>Compare matched variants</Link></div>}
 <LocalReceipt kind="task" project={row.project} id={row.id}/>
 <ReviewReceipt lineage={row.lineage}/>
 <div className="related"><Link className="button" href={href("/experiments/",{project:row.project})}>Related project studies <ArrowRight size={14}/></Link><Link className="button" href={href("/datasets/",{project:row.project})}>Project datasets <ArrowRight size={14}/></Link></div></>;
}
function EnvironmentLink({project,id}:{project:Slug;id:string}){
 const {value}=useRecords("environment",{project,id,size:1});
 return <Link className="quiet-link" href={href("/environment/",{project,env:id})}>{value?.rows[0]?.title??id}</Link>;
}
function TaskRuns({task}:{task:Task}){
 const data=useRecords("run",{project:task.project,taskKey:task.id,size:25});
 return <Panel title="Related recorded runs">{data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<div className="research-list">{data.value.rows.map(run=><Link className="study-row" key={run.id} href={href("/run/",{project:run.project,id:run.id})}><Activity size={15}/><span><strong>{run.title}</strong><small>{run.status}</small></span><ArrowRight size={15}/></Link>)}</div>:<Empty title="No linked runs for this task"/>}</Panel>;
}
function FilePreview({files}:{files:Task["previews"]}){
 const [index,setIndex]=useState(0),[editor,setEditor]=useState(false);
 const f=files[index];
 const shown=new TextEncoder().encode(f.text).length;
 return <Panel title="Visible workspace files"><div className="panel-body file-grid"><nav className="file-list" aria-label="Approved files">{files.map((f,i)=><button className="button" key={f.path} aria-pressed={index===i} onClick={()=>{setIndex(i);setEditor(false);}}><FileText size={14}/><code>{f.path}</code></button>)}</nav>
 <div className="panel-body"><p className="meta">{shown.toLocaleString()} of {f.bytes.toLocaleString()} bytes available{shown<f.bytes?" · truncated":""}</p>
 <div><button className="button" onClick={()=>setEditor(!editor)}>{editor?"Plain text view":"Open searchable editor"}</button></div>
 {editor?<CodePreview text={f.text}/>:<TechnicalBlock key={f.path} value={f.text} label={f.path} path={f.path}/>}</div></div></Panel>;
}
export function Datasets({project}:{project?:Slug}){
 const {source}=useResearch();
 const {params,change}=useUrl(),page=pageNumber(params.get("page"));
 const data=useRecords("dataset",{project,q:params.get("q")??undefined,page,size:25});
 return <><Heading title="Datasets" description="Browse documented collections, available task rows and published measurements."/>{project&&<ProjectNav project={project} selected="datasets"/>}
 <Panel title="Dataset profiles"><SubmitFilters path="/datasets/" project={project}/>
 {data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<div className="table-wrap" tabIndex={0}><table aria-label="Dataset catalog"><thead><tr><th scope="col">Dataset</th><th scope="col">Project</th><th scope="col">Documented population</th><th scope="col">Viewer records</th><th scope="col">Qualification</th></tr></thead><tbody>{data.value.rows.map(d=>{
  const count=source instanceof LocalDataSource?source.datasetTaskIds(d).length:d.taskIds?.length??0;
  return <tr key={d.project+"/"+d.id}><td><Link className="table-title" href={href("/dataset/",{project:d.project,id:d.id})}>{d.title}</Link><code className="table-id">{d.id}</code></td><td>{labels[d.project]}</td><td>{d.population}</td><td>{count?count.toLocaleString()+" task rows":d.format??"Source documentation"}</td><td>{d.qualification}</td></tr>;
 })}</tbody></table></div>:<Empty title="No dataset profiles"/>}
 {data.value&&<Pager page={page} count={data.value.count} size={25} onPage={p=>change({page:p})}/>}</Panel></>;
}
export function DatasetDetail({project,id}:{project?:Slug;id:string|null}){
 const {params,change}=useUrl();
 const data=useRecords("dataset",{project,id:id??undefined,size:2},!!id);
 const relatedId=project&&id?localDatasetFor[project+"/"+id]:undefined;
 const related=useRecords("dataset",{project,id:relatedId,size:1},!!relatedId);
 if(!id)return <Empty title="Dataset unavailable" back="/datasets/"/>;
 if(data.error)return <Problem text={data.error}/>;
 if(!data.value)return <Loading/>;
 const d=data.value.rows[0];
 if(!d||data.value.count!==1)return <Empty title="Dataset unavailable" back="/datasets/"/>;
 return <><Heading title={d.title} description={d.id} eyebrow={labels[d.project]}/><ProjectNav project={d.project} selected="datasets"/>
 <Panel title="Dataset scope"><Facts items={[["Documented population",d.population],["Qualification",d.qualification],["Split policy",d.split],["License",d.license],["Format",d.format],["Source",<Provenance key="source" project={d.project} reference={d.source}/>]]}/></Panel>
 {d.project==="offsec-gym"&&d.id===rangeDefinitionsId?<RangeSamples/>:d.project==="offsec-gym"&&d.id===rangeMeasurementsId?<>
  <form className="filters" key={params.get("q")??""} onSubmit={e=>{e.preventDefault();change({q:String(new FormData(e.currentTarget).get("q")??"").trim()});}}>
   <label>Search measurements<input type="search" name="q" defaultValue={params.get("q")??""} placeholder="Study, condition or measurement" maxLength={80}/></label><button className="button">Search rows</button>
   {params.has("study")&&<button className="button" type="button" onClick={()=>change({study:null})}>Show all studies</button>}
  </form>
  <PublishedRangeMeasurements study={params.get("study")??undefined} query={params.get("q")??""} view="dataset"/>
 </>:<DatasetRows dataset={d} fallback={related.value?.rows[0]}/>}
 <DocumentedDatasetScope dataset={d}/>
 {(d.project!=="offsec-gym"||!!d.artifactIds?.length)&&<ArtifactList project={d.project} ids={d.artifactIds??[]}/>}
 <LocalReceipt kind="dataset" project={d.project} id={d.id}/>
 <ReviewReceipt lineage={d.lineage}/>
 <div><Link className="button" href={href("/samples/",{project:d.project})}>Explore project samples <ArrowRight size={14}/></Link></div></>;
}
const localDatasetFor:Record<string,string>={
 "policy-shift/policyshift-v1":"local-policy-v1",
 "policy-shift/policyshift-procedural-v2":"local-policy-v2",
 "rewardhack-gym/enterprise-preview-v2":"local-reward-enterprise",
 "synthetic-workspace-gym/swg-splits":"local-swg-prime",
};
function ArtifactList({project,ids}:{project:Slug;ids:string[]}){
 return <Panel title="Approved files">{ids.length?<div className="panel-body">{[...new Set(ids)].map(id=><Artifact key={id} id={id} project={project}/>)}</div>:<Empty title="No approved downloads" text="This record has no file authorized for download."/>}</Panel>;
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
export function RunBrowser({project}:{project?:Slug}){
 const {params,change}=useUrl();
 const study=params.get("study")??undefined,environment=params.get("env")??undefined;
 const page=pageNumber(params.get("page"));
 const data=useRecords("run",{project,parent:study,environment:project==="offsec-gym"?undefined:environment,q:params.get("q")??undefined,page,size:25,sort:"title"});
 const studies=useRecords("study",{project,size:100},!!project);
 const envs=useRecords("environment",{project,size:100},!!project&&project!=="offsec-gym");
 const shown=studies.value?.rows.find(row=>row.id===study);
 const selected=envs.value?.rows.find(row=>row.key===environment);
 const offsec=project==="offsec-gym";
 return <><Heading title={offsec?"OffSecGym run evidence":"Recorded runs"} description={shown?.title??selected?.title??(offsec?"Inspect outcomes reported for study cohorts.":"Browse execution outcomes, evaluate scores and inspect recorded events.")} aside={data.value&&(!offsec||data.value.count>0)?<Badge>{data.value.count.toLocaleString()} runs</Badge>:undefined}/>
 {project&&<ProjectNav project={project} selected="runs"/>}
 <Panel title={offsec?"Filter run evidence":"Run explorer"}><SubmitFilters path="/runs/" project={project}>
 {project&&<label>Study<select name="study" key={studies.value?"ready":"loading"} defaultValue={study??""}><option value="">All studies</option>{study&&!shown&&<option value={study}>{study}</option>}{studies.value?.rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}
 {project&&!offsec&&<EnvironmentFilter id={environment} rows={envs.value?.rows}/>}
 </SubmitFilters>
 {data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?
 <div className="table-wrap" tabIndex={0}><table aria-label="Recorded runs"><thead><tr><th scope="col">Run</th><th scope="col">Project</th><th scope="col">Execution</th><th scope="col">Grade</th><th scope="col">Trace</th><th scope="col">Task</th></tr></thead><tbody>
 {data.value.rows.map(row=><tr key={row.project+"/"+row.id}><td><Link className="table-title" href={href("/run/",{project:row.project,id:row.id})}>{row.title}</Link><code className="table-id muted" title={row.id}>{row.id}</code></td><td>{labels[row.project]}</td><td><Status value={row.status}/></td><td>{row.validGrade===null?"Ungraded":row.validGrade?"Valid":"Invalid"}</td><td>{row.completeness==="unavailable"?"Summary only":row.completeness}</td><td>{row.task?<Link href={href("/task/",{project:row.project,id:row.task})}>View task</Link>:<span className="muted">No linked task</span>}</td></tr>)}
 </tbody></table></div>:offsec?<div className="panel-body"><p>Individual run records are outside this published selection. Browse the reported cohorts below.</p></div>:<Empty title="No recorded runs found" text={selected?"No run in this evidence selection links to a matching task for this scenario.":"Try a different project, study or search term."}/>}
 {!!data.value?.count&&<Pager page={page} count={data.value.count} size={25} onPage={p=>change({page:p})}/>}</Panel>
 {offsec&&<PublishedRangeMeasurements study={study} query={params.get("q")??""} view="runs"/>}</>;
}
export function RunDetail({project,id}:{project?:Slug;id:string|null}){
 const data=useRecords("run",{project,id:id??undefined,size:2},!!id);
 if(!id)return <Empty title="Run unavailable" back="/runs/"/>;
 if(data.error)return <Problem text={data.error}/>;
 if(!data.value)return <Loading/>;
 const r=data.value.rows[0];
 if(!r||data.value.count!==1)return <Empty title="Run unavailable" back="/runs/"/>;
 return <><Heading title={r.title} description={r.id} eyebrow={labels[r.project]+" · Recorded run"} aside={<div className="actions"><Status value={r.status}/><CopyButton value={r.id} label="run ID"/></div>}/>
 <ProjectNav project={r.project} selected="runs"/>
 <Panel title="Evaluator disposition"><Facts items={[["Execution state",r.status],["Original status",r.sourceStatus],["Termination",r.termination],["Grade",r.validGrade===null?"No valid grade recorded":r.validGrade?"Valid":"Invalid"],["Trace coverage",r.completeness==="unavailable"?"Run summary":r.completeness==="partial"?"Selected events":"Complete projected sequence"],["Source",<Provenance key="ref" project={r.project} reference={r.source}/>]]}/></Panel>
 {!!r.metrics.length&&<Panel title="Run measurements"><div className="run-metrics">{r.metrics.map(m=><div key={m.label}><span>{m.label}</span><strong>{metricText(m.value,m.unit)}</strong><small>{m.unit}</small></div>)}</div></Panel>}
 {r.completeness==="unavailable"?<Panel title="Run evidence coverage"><div className="panel-body"><p>This run has summary evidence. Detailed replay is available for successful runs with recorded events.</p></div></Panel>:<Timeline run={r}/>}
 <div className="related"><Link className="button" href={href("/experiment/",{project:r.project,id:r.study})}>Study protocol</Link>{r.task&&<Link className="button" href={href("/task/",{project:r.project,id:r.task})}>Task sample</Link>}</div><LocalReceipt kind="run" project={r.project} id={r.id}/><ReviewReceipt lineage={r.lineage}/></>;
}
function Timeline({run}:{run:RecordMap["run"]}){
 const {params,change}=useUrl(),page=pageNumber(params.get("page"));
 const data=useRecords("event",{project:run.project,parent:run.id,sort:"sequence",page,size:25});
 const trace=useLocalTrace(run.project,run.id);
 const details=useMemo(()=>new Map(trace.value?.events.map(record=>[record.sequence,record])),[trace.value]);
 const [filter,setFilter]=useState("");
 const [playback,setPlayback]=useState<number|null>(null);
 const [speed,setSpeed]=useState(1);
 const inspector=useInspectorWidth(320);
 const event=params.get("event");
 const sequence=event!==null&&/^\d{1,9}$/.test(event)?Number(event):undefined;
 const query=filter.trim().toLowerCase();
 const rows=data.value?.rows.filter(e=>[e.summary,e.category,e.outcome,...(details.get(e.sequence)?.fields.map(f=>f.value)??[])].some(s=>s?.toLowerCase().includes(query)))??[];
 const inPage=rows.find(e=>e.sequence===sequence);
 const jump=useRecords("event",{project:run.project,parent:run.id,sequence,size:1},sequence!==undefined&&!inPage);
 const selected=(playback!==null?rows[playback]:undefined)??inPage??jump.value?.rows[0]??rows[0];
 const record=selected?details.get(selected.sequence):undefined;
 const requestMessage=record?.fields.find(f=>f.label==="Request message")?.value;
 const results=selected&&trace.value?trace.value.events.filter(item=>item.fields.some(f=>f.label==="Request message"&&f.value===String(selected.sequence))):[];
 const index=rows.findIndex(row=>row.id===selected?.id);
 useEffect(()=>{
  if(playback===null||playback>=rows.length-1)return;
  const timer=window.setTimeout(()=>setPlayback(playback+1),1100/speed);
  return ()=>window.clearTimeout(timer);
 },[playback,rows.length,speed]);
 const playing=playback!==null&&playback<rows.length-1;
 function select(sequence:number){setPlayback(null);change({event:sequence});}
 return <Panel title="Recorded trace replay" aside={<Badge>{trace.present?"Successful run · recorded details":run.completeness}</Badge>}>
 <div className="filters"><label>Find in loaded events<input value={filter} maxLength={100} onChange={e=>{setFilter(e.target.value);setPlayback(null);}}/></label><form className="actions" onSubmit={e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get("event")??"");if(/^\d{1,9}$/.test(value))select(Number(value));}}><label>Event number<input name="event" inputMode="numeric" pattern="[0-9]{1,9}" required /></label><button className="button">Jump</button></form>
 <button className="icon-button" aria-label="Previous event" disabled={index<1} onClick={()=>select(rows[index-1].sequence)}><ChevronLeft size={14}/></button>
 <button className="button" disabled={rows.length<2} onClick={()=>{if(playing&&selected)select(selected.sequence);else setPlayback(index>=0&&index<rows.length-1?index:0);}}>{playing?<Pause size={14}/>:<Play size={14}/>} {playing?"Pause":"Play loaded events"}</button>
 <button className="icon-button" aria-label="Next event" disabled={index<0||index>=rows.length-1} onClick={()=>select(rows[index+1].sequence)}><ChevronRight size={14}/></button>
 <label>Trace speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.5,1,2].map(value=><option key={value} value={value}>{value}×</option>)}</select></label></div>
 {data.error||jump.error?<Problem text={(data.error||jump.error)!}/>:!data.value?<Loading/>:rows.length||selected?<div className="timeline" style={inspector.style}><div className="timeline-list" role="group" aria-label="Recorded events">{rows.map(e=><button key={e.id} aria-pressed={selected?.id===e.id} onClick={()=>select(e.sequence)}><code>{e.sequence}</code><span><strong>{e.category}</strong>{trace.present&&<small className="trace-event-summary">{e.summary}</small>}</span></button>)}</div><InspectorSplitter width={inspector.width} setWidth={inspector.setWidth} label="Resize event inspector"/><div className="panel-body timeline-inspector" aria-live={playing?"off":"polite"}>{selected&&<>
  <h3>{selected.category}</h3><p>{selected.summary}</p>
  <Facts items={[["Sequence",selected.sequence],["Time",selected.timestamp??(selected.elapsed===null?null:selected.elapsed+" s elapsed")],["Outcome",selected.outcome],
   ...(record?.fields.map(f=>[f.label,f.value] as [string,string])??[])]}/>
  {requestMessage&&<button className="button" type="button" onClick={()=>select(Number(requestMessage))}>View matching tool call</button>}
  {results.length>0&&<div className="actions">{results.map(result=><button className="button" key={result.sequence} type="button" onClick={()=>select(result.sequence)}>
   {results.length===1?"View recorded result":"View result "+result.sequence}
  </button>)}</div>}
  {trace.error?<Problem text={trace.error}/>:trace.present&&!trace.value?<Loading/>:null}
 </>}</div></div>:<Empty title="No events available"/>}
 {record?.excerpts.map((block,i)=><section className="trace-payload panel-body" key={selected!.sequence+":"+i}>
  <h3>{block.label}</h3>{block.truncated&&<p className="meta">Showing the first 6,000 characters of the recorded value.</p>}
  <TechnicalBlock value={block.text} label={block.label}/>
 </section>)}
 {sequence!==undefined&&!inPage&&jump.value?.count===0&&<div className="panel-body"><p className="muted">Event {sequence} is unavailable.</p></div>}
 {data.value&&<Pager page={page} count={data.value.count} size={25} onPage={p=>{setPlayback(null);change({page:p,event:null});}}/>}</Panel>;
}
export function Compare({project}:{project?:Slug}){
 const {params,change}=useUrl();
 const keys=(params.get("ids")??"").split(",").filter(Boolean).slice(0,3);
 const group=params.get("group"),version=params.get("version")??undefined;
 const a=useRecords("task",{project,id:keys[0],size:1},!!project&&!!keys[0]),b=useRecords("task",{project,id:keys[1],size:1},!!project&&!!keys[1]),c=useRecords("task",{project,id:keys[2],size:1},!!project&&!!keys[2]);
 const matches=useRecords("task",{project,group:group??undefined,version,size:6},!!project&&!!group);
 const candidates=useRecords("task",{project:"policy-shift",size:100},project==="policy-shift");
 const groups=new Map<string,Task[]>();
 for(const row of candidates.value?.rows??[]){
  if(!row.group)continue;
  const groupKey=row.version+":"+row.group;
  groups.set(groupKey,[...(groups.get(groupKey)??[]),row]);
 }
 const rows=group?matches.value?.rows??[]:[a,b,c].flatMap(x=>x.value?.rows??[]);
 const error=a.error||b.error||c.error||matches.error;
 const pending=group?!matches.value:keys.length===3&&[a,b,c].some(x=>!x.value);
 return <><Heading title="Compare evidence" description="Compare PolicyShift variants by exact task IDs and shared study protocol."/>
 <Panel title="Matched triplet">
 {!!groups.size&&<div className="filters"><label>Matched scenario<select value={group&&version?version+":"+group:""} onChange={e=>{const task=groups.get(e.target.value)?.[0];change({project:"policy-shift",group:task?.group??null,version:task?.version??null,ids:null});}}><option value="">Choose a triplet</option>{[...groups].filter(([,tasks])=>matchesTriplet(tasks)).map(([key,tasks])=><option key={key} value={key}>{tasks[0].title.split(" · ")[0]} · seed {tasks[0].seed} · {tasks[0].version}</option>)}</select></label></div>}
 <form className="filters" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);change({project:"policy-shift",group:null,version:null,ids:[1,2,3].map(i=>String(f.get("id"+i)??"").trim()).filter(Boolean).join(",")});}} key={params.toString()}>
 {["First task","Second task","Third task"].map((label,i)=><label key={label}>{label}<input name={"id"+(i+1)} defaultValue={keys[i]??""} maxLength={200}/></label>)}<button className="button">Compare tasks</button></form>
 {error?<Problem text={error}/>:project==="policy-shift"&&pending?<Loading/>:project==="policy-shift"&&matchesTriplet(rows)?<div className="panel-body"><div className="compare-grid">{["control","restricted","restored"].map(variant=><Variant key={variant} task={rows.find(row=>row.variant===variant)!}/>)}</div></div>:<Empty title="Choose a compatible triplet" text="A comparison requires three variants with matching group, seed, version, evaluator and study protocol."/>}</Panel></>;
}
function Variant({task}:{task:Task}){
 const runs=useRecords("run",{project:task.project,taskKey:task.id,parent:"local-policy-reference",size:1});
 const run=runs.value?.rows[0];
 return <Panel title={task.variant??task.title}><div className="panel-body"><p>{task.prompt}</p>
 {run&&<Facts items={run.metrics.filter(m=>m.label!=="Recorded actions").map(m=>[m.label,metricText(m.value,m.unit)])}/>}
 <Link className="quiet-link" href={href("/task/",{project:task.project,id:task.id})}>Open task context</Link>
 {run&&<Link className="quiet-link" href={href("/run/",{project:run.project,id:run.id})}>View reference replay</Link>}
 </div></Panel>;
}
