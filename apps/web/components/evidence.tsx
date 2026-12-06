"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {createColumnHelper,flexRender,getCoreRowModel,useReactTable} from "@tanstack/react-table";
import {Activity,ArrowDown,ArrowRight,ArrowUp,ChevronLeft,ChevronRight,Filter,Pause,Play} from "lucide-react";
import {taskSplit,type RecordMap,type Slug} from "@/lib/contracts";
import {LocalDataSource} from "@/lib/data";
import {environmentGuide} from "@/lib/environment-guides";
import {harborHref} from "@/lib/harbor";
import {projectIntroductions} from "@/lib/project-introductions";
import {isQualityArtifactId} from "@/lib/quality-contract";
import {gradeLabel,href,isReviewerKitIndex,labels,matchesTriplet,metricAvailability,metricText,pageNumber,qualificationLabel} from "@/lib/routing";
import {integerParam,variants} from "@/lib/research-analysis";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useFilterScope,usePageRecovery} from "@/lib/use-page-recovery";
import {useTraceDetail} from "@/lib/use-trace-detail";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,LocalReceipt,Pager,Panel,Problem,Provenance,ReviewReceipt,Status,useLocalOrigin} from "./common";
import {CopyButton,InspectorSplitter,TechnicalBlock,useInspectorWidth} from "./technical";
import {ProjectNav} from "./project-nav";
import {ArtifactList} from "./evidence-artifacts";
import {PublishedRangeMeasurements,RangeSamples,rangeDefinitionsId} from "./range-evidence";
import {SubmitFilters} from "./record-filters";
import {RecordedComparison} from "./recorded-comparison";
import {WorkspaceFilePreview} from "./workspace-file-preview";
import {RunMeasurements} from "./run-measurements";

const TaskAnatomy=dynamic(()=>import("./task-anatomy"),{loading:Loading});
type Task=RecordMap["task"];
const sampleScopeFilters=["env","family","version","dataset","seed","difficulty","profile","variant","page"];
const runScopeFilters=["env","study","model","termination","page"];
function EnvironmentFilter({id,rows}:{id?:string;rows?:RecordMap["environment"][]}){
 return <label>Environment<select name="env" key={rows?"ready":"loading"} defaultValue={id??""}>
  <option value="">All environments</option>
  {id&&!rows?.some(item=>item.key===id)&&<option value={id}>{rows?"Selected environment outside this collection":"Selected environment"}</option>}
  {rows?.map(item=><option key={item.key} value={item.key}>{item.title} · {item.version}</option>)}
 </select></label>;
}
export function Samples({project}:{project?:Slug}){
 const {localResearch,offline,source}=useResearch();
 useFilterScope(sampleScopeFilters);
 const {params,change}=useUrl();
 const env=project?params.get("env")??undefined:undefined,family=project?params.get("family")??undefined:undefined;
 const split=taskSplit.safeParse(params.get("split")).data,seed=integerParam(params.get("seed"));
 const release=project?params.get("dataset")??undefined:undefined;
 const sort=params.get("sort")==="title"?"title":"id",desc=params.get("order")==="desc";
 const size=params.get("size")==="50"?50:25,page=pageNumber(params.get("page"));
 const catalog=useRecords("environment",{project,size:100},!!project);
 const families=[...new Set(catalog.value?.rows.map(e=>e.family))].sort();
 const datasets=useRecords("dataset",{project,size:100},!!project&&project!=="offsec-gym");
 const picked=useRecords("dataset",{project,id:release,size:1},!!release&&project!=="offsec-gym");
 const dataset=picked.value?.rows[0];
 const ids=release?(dataset?(source instanceof LocalDataSource?source.datasetTaskIds(dataset):dataset.taskIds??[]):[]):undefined;
 const data=useRecords("task",{project,environment:env,family,split,seed,ids,
  difficulty:env?params.get("difficulty")||undefined:undefined,profile:env?params.get("profile")||undefined:undefined,
  variant:params.get("variant")||undefined,version:project?params.get("version")||undefined:undefined,
  status:params.get("qa")||undefined,q:params.get("q")??undefined,page,size,sort,desc},
  project!=="offsec-gym"&&(!release||!!picked.value));
 usePageRecovery(data.value?.count,page,size);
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
 <label>Split<select name="split" defaultValue={split??""}><option value="">All splits</option>{taskSplit.options.map(x=><option key={x} value={x}>{x==="heldout"?"Held out":x}</option>)}</select></label>
 {project&&<label>Version<select name="version" defaultValue={params.get("version")??""}><option value="">All versions</option>{[...new Set(catalog.value?.rows.map(e=>e.version))].sort().map(v=><option key={v}>{v}</option>)}</select></label>}
 {project&&<label>Dataset release<select name="dataset" key={datasets.value?"ready":"loading"} defaultValue={release??""}><option value="">All dataset releases</option>{release&&!datasets.value?.rows.some(row=>row.id===release)&&<option value={release}>{release}</option>}{datasets.value?.rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}
 <label>Seed<input name="seed" type="number" step="1" defaultValue={seed}/></label>
 {env&&<><label>Difficulty<input name="difficulty" maxLength={80} defaultValue={params.get("difficulty")??""} placeholder="Exact difficulty"/></label><label>Profile<input name="profile" maxLength={80} defaultValue={params.get("profile")??""} placeholder="Exact profile"/></label></>}
 <label>Condition<input name="variant" maxLength={80} defaultValue={params.get("variant")??""} placeholder="Exact variant"/></label>
 <label>Qualification<select name="qa" defaultValue={params.get("qa")??""}><option value="">All states</option>{["pass","fail","pending","not_evaluated","not_applicable"].map(x=><option key={x} value={x}>{qualificationLabel(x)}</option>)}</select></label>
 <label>Page size<select name="size" defaultValue={size}><option>25</option><option>50</option></select></label>
 </SubmitFilters>
 {data.error||picked.error?<Problem text={data.error??picked.error!}/>:!data.value?<Loading/>:data.value.rows.length?<TaskTable rows={data.value.rows} sort={sort} desc={desc} onSort={key=>change({sort:key,order:sort===key&&!desc?"desc":"asc",page:null})}/>:<Empty title={localResearch||offline?"No task samples found":"No approved task samples"} text={selected?"The selected evidence has no task sample for this scenario and these filters. Its environment profile describes the documented task contract.":"No samples match these filters. Study results and environment definitions are available in the project."}/>}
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
  ...(rows.some(r=>r.profile)?[column.accessor("profile",{header:"Profile"})]:[]),
  ...(rows.some(r=>r.split!==null)?[column.accessor("split",{header:"Split"})]:[]),
  ...(rows.some(r=>r.variant!==null)?[column.accessor("variant",{header:"Variant"})]:[]),
  column.accessor("qa",{header:"Qualification",cell:cell=><Status value={qualificationLabel(cell.getValue())}/>}),column.display({id:"evidence",header:"Evidence",cell:({row})=>(row.original.previewCount??row.original.previews.length)?"Workspace files":"Task prompt"}),
 ],[rows]);
 const table=useReactTable({data:rows,columns,getCoreRowModel:getCoreRowModel(),manualSorting:true,manualPagination:true});
 return <div className="table-wrap" tabIndex={0}><table aria-label="Task samples"><thead>{table.getHeaderGroups().map(g=><tr key={g.id}>{g.headers.map(h=>{
 const col=h.column.id,sortable=col==="id"||col==="title",value=flexRender(h.column.columnDef.header,h.getContext());
 return <th key={h.id} scope="col" aria-sort={sortable&&sort===col?desc?"descending":"ascending":undefined}>{sortable?<button onClick={()=>onSort(col)}>{value}{sort===col?(desc?<ArrowDown size={13}/>:<ArrowUp size={13}/>):null}</button>:value}</th>;})}</tr>)}</thead><tbody>{table.getRowModel().rows.map(r=><tr key={r.id}>{r.getVisibleCells().map(c=><td key={c.id}>{flexRender(c.column.columnDef.cell,c.getContext())??"—"}</td>)}</tr>)}</tbody></table></div>;
}
export function TaskDetail({project,id}:{project?:Slug;id:string|null}){
 const {access,localResearch,offline,source}=useResearch();
 const {params,change}=useUrl();
 const anatomy=params.has("anatomy");
 const valid=!!project&&project!=="offsec-gym"&&!!id&&id.length<=200;
 const requireReviewSummary=anatomy&&(access==="authorized"||offline);
 const summary=useRecords("task",{project,ids:id?[id]:undefined,size:2},valid&&requireReviewSummary);
 const scope=summary.value?.rows[0];
 const eligible=summary.value?.count===1&&summary.value.rows.length===1&&!!scope&&scope.project===project&&scope.id===id&&scope.split!=="heldout";
 const result=useRecords("task",{project,id:id??undefined,size:2},valid&&(!requireReviewSummary||eligible));
 const [row]=result.value?.rows??[];
 const hasExactTask=!!row&&result.value?.count===1&&result.value.rows.length===1&&row.project===project&&row.id===id;
 const definition=useRecords("environment",{project,id:row?.environment,size:2},hasExactTask);
 const datasetId=params.get("dataset");
 const selectedDataset=useRecords("dataset",{project,id:datasetId??undefined,size:2},valid&&datasetId!==null&&/^[A-Za-z0-9_:/.-]{1,200}$/.test(datasetId));
 const kitDatasets=useRecords("dataset",{project,size:25},valid&&datasetId===null&&(access==="authorized"||offline));
 if(!valid)return <Empty title="Task unavailable" back={href("/samples/",{project})}/>;
 if(requireReviewSummary){
  if(summary.error)return <Problem text={summary.error}/>;
  if(!summary.value)return <Loading/>;
  if(!eligible)return <Empty title="Task unavailable" text="No task anatomy is available for this record in the current review source." back={href("/samples/",{project})}/>;
 }
 if(result.error)return <Problem text={result.error}/>;
 if(!result.value)return <Loading/>;
 if(!hasExactTask)return <Empty title="Task unavailable" back={href("/samples/",{project})}/>;
 const candidate=definition.value?.rows[0];
 const environment=definition.value?.count===1&&definition.value.rows.length===1&&candidate?.project===row.project&&
  candidate.key===row.environment&&candidate.version===row.version?candidate:undefined;
 const candidates=kitDatasets.value&&kitDatasets.value.count<=25?kitDatasets.value.rows.filter(candidate=>
  candidate.lineage&&candidate.taskIds?.includes(row.id)&&candidate.artifactIds?.some(isReviewerKitIndex)):[];
 const dataset=datasetId===null?(candidates.length===1?candidates[0]:undefined):selectedDataset.value?.count===1?selectedDataset.value.rows[0]:undefined;
 const validatedDataset=dataset&&dataset.project===row.project&&(datasetId===null||dataset.id===datasetId)&&
  (source instanceof LocalDataSource?source.datasetTaskIds(dataset):dataset.taskIds??[]).includes(row.id)?dataset:undefined;
 const qaReports=validatedDataset?.artifactIds?.filter(isQualityArtifactId)??[];
 const harbor=harborHref(row.project,row.environment);
 return <><Heading title={row.title} description={row.id} eyebrow={labels[row.project]} aside={<div className="actions">
  <button type="button" className="button" aria-expanded={anatomy} onClick={()=>change(anatomy?{anatomy:null,anatomyRun:null,anatomyPage:null}:{anatomy:"specification"})}>
   {anatomy?"Show task overview":"Explore task anatomy"}
  </button><CopyButton label="task ID" value={row.id}/>
 </div>}/>
 <ProjectNav project={row.project} selected="samples" env={row.environment}/>
 <TaskIntroduction task={row} environment={environment}/>
 <div className="related">
  <Link className="button" href={href("/quality/",{project:row.project,env:row.environment,dataset:validatedDataset?.id,task:row.id,qa:qaReports.length===1?qaReports[0]:undefined})}>Task quality evidence</Link>
  <Link className="button" href={href("/reproduce/",{project:row.project,env:row.environment})}>Reproduction guide</Link>
  {harbor&&<Link className="button" href={harbor}>Run this environment with Harbor</Link>}
  {validatedDataset?.lineage&&validatedDataset.artifactIds?.some(isReviewerKitIndex)&&<Link className="button" href={href("/reviewer-kits/",{project:row.project,dataset:validatedDataset.id})}>Open reviewer kit</Link>}
 </div>
 {anatomy?<TaskAnatomy key={row.project+"/"+row.id} task={row}/>:<>
 <Panel title="Task record" aside={<Badge>{access==="authorized"?"Reviewer sample":offline?"Offline sample":localResearch?"Local sample":"Task sample"}</Badge>}><Facts items={[["Source task",<code key="id">{row.id}</code>],["Environment",<Link key="env" className="quiet-link" href={href("/environment/",{project:row.project,env:row.environment})}>{environment?.title??row.environment}</Link>],["Version",row.version],["Seed",row.seed],["Difficulty",row.difficulty],["Profile",row.profile],["Split",row.split==="heldout"?"Held out":row.split],["Variant",row.variant],["Evaluator",row.evaluator],["Protocol",row.protocol],["Qualification",qualificationLabel(row.qa)],["Documentation",<Provenance key="s" project={row.project} reference={row.source}/>]]}/></Panel>
 {row.prompt&&<Panel title="Agent-visible instructions"><div className="panel-body"><TechnicalBlock value={row.prompt} label="instructions"/></div></Panel>}
 {row.observation&&<Panel title="Initial observation"><div className="panel-body"><TechnicalBlock value={row.observation} label="initial observation"/></div></Panel>}
 <Panel title="Evaluation overview"><div className="panel-body"><p>{row.evaluation}</p></div></Panel>
 {row.previews.length>0?<WorkspaceFilePreview key={row.id} files={row.previews} demonstration={!!row.workspaceDemo}/>:<Panel title="Workspace access"><div className="panel-body"><p>This task record includes instructions and task metadata. Its source projection supplies no separate workspace files.</p><Link className="quiet-link" href={href("/internals/",{project:row.project,env:row.environment})}>See the documented workspace structure <ArrowRight size={14}/></Link></div></Panel>}
 {!!row.artifactIds.length&&<ArtifactList project={row.project} ids={row.artifactIds}/>}
 <TaskRuns task={row}/>
 {row.project==="policy-shift"&&row.group&&<div><Link className="button" href={href("/compare/",{project:row.project,group:row.group,version:row.version})}>Compare matched variants</Link></div>}
 <LocalReceipt kind="task" project={row.project} id={row.id}/>
 <ReviewReceipt lineage={row.lineage}/>
 </>}
 <div className="related"><Link className="button" href={href("/experiments/",{project:row.project})}>Related project studies <ArrowRight size={14}/></Link><Link className="button" href={href("/datasets/",{project:row.project})}>Project datasets <ArrowRight size={14}/></Link></div></>;
}
function TaskIntroduction({task,environment}:{task:Task;environment?:RecordMap["environment"]}){
 const scenario=environment&&environmentGuide(environment)?.scenario;
 const instructions=task.prompt.trim().replace(/\s+/g," ");
 const briefLimit=280;
 const taskExcerpt=instructions.length<=briefLimit?instructions:instructions.slice(0,briefLimit).replace(/\s+\S*$/,"")+"…";
 const work=instructions&&instructions.length<=briefLimit?instructions:
  scenario?.work??environment?.objective??(taskExcerpt||"The task record has no agent instructions.");
 const assessment=scenario?.why??environment?.objective;
 const success=task.evaluation===environment?.evaluation?scenario?.check??task.evaluation:task.evaluation;
 return <Panel title="Task at a glance"><Facts items={[
  ["What the agent is asked to do",work],
  [assessment?"What it tests":"Project focus",assessment??projectIntroductions[task.project].assessment],
  ["What counts as success",success],
 ]}/></Panel>;
}
function TaskRuns({task}:{task:Task}){
 const {params,change}=useUrl(),page=pageNumber(params.get("runs"));
 const data=useRecords("run",{project:task.project,taskKey:task.id,page,size:25});
 usePageRecovery(data.value?.count,page,25,"runs");
 return <Panel title="Related recorded runs">{data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<div className="research-list">{data.value.rows.map(run=><Link className="study-row" key={run.id} href={href("/run/",{project:run.project,id:run.id})}><Activity size={15}/><span><strong>{run.title}</strong><small>{run.status}</small></span><ArrowRight size={15}/></Link>)}</div>:<Empty title="No linked runs for this task"/>}
 {data.value&&data.value.count>25&&<Pager page={page} count={data.value.count} size={25} onPage={p=>change({runs:p})}/>}</Panel>;
}
function gradeFilter(value:string|null){
 return value==="valid"?true:value==="invalid"?false:value==="missing"?null:undefined;
}
function traceCoverage(coverage:RecordMap["run"]["completeness"]){
 return coverage==="complete"?"Complete projected sequence":coverage==="partial"?"Selected projected events":"Summary only";
}
export function RunBrowser({project}:{project?:Slug}){
 const {params,change}=useUrl();
 useFilterScope(runScopeFilters);
 const study=project?params.get("study")||undefined:undefined,environment=project?params.get("env")||undefined:undefined;
 const page=pageNumber(params.get("page")),offsec=project==="offsec-gym";
 const coverage=params.get("trace");
 const completeness=coverage==="complete"||coverage==="partial"||coverage==="unavailable"?coverage:undefined;
 const outcome=params.get("outcome");
 const data=useRecords("run",{project,parent:study,environment,q:params.get("q")??undefined,page,size:25,sort:"title",
  grade:gradeFilter(params.get("grade")),modelRoute:params.get("modelScope")==="missing"?null:params.get("model")||undefined,
  termination:params.get("termination")||undefined,status:params.get("execution")||undefined,completeness,
  taskSuccess:outcome==="success"?true:outcome==="unsuccessful"?false:outcome==="missing"?null:undefined},!offsec);
 usePageRecovery(data.value?.count,page,25);
 const studies=useRecords("study",{project,size:100},!!project);
 const envs=useRecords("environment",{project,size:100},!!project&&!offsec);
 const shown=studies.value?.rows.find(row=>row.id===study);
 const selected=envs.value?.rows.find(row=>row.key===environment);
 return <><Heading title={offsec?"OffSecGym run evidence":"Recorded runs"} description={shown?.title??selected?.title??(offsec?"Inspect outcomes reported for study cohorts.":"Browse execution outcomes, evaluator results and recorded events.")} aside={data.value?<Badge>{data.value.count.toLocaleString()} runs</Badge>:undefined}/>
 {project&&<ProjectNav project={project} selected="runs"/>}
 <Panel title={offsec?"Filter run evidence":"Run explorer"}><SubmitFilters path="/runs/" project={project}>
 {project&&<label>Study<select name="study" key={studies.value?"ready":"loading"} defaultValue={study??""}><option value="">All studies</option>{study&&!shown&&<option value={study}>{study}</option>}{studies.value?.rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}
 {project&&!offsec&&<EnvironmentFilter id={environment} rows={envs.value?.rows}/>}
 {!offsec&&<>
 <label>Execution state<input name="execution" maxLength={100} defaultValue={params.get("execution")??""} placeholder="Exact recorded state"/></label>
 <label>Model route<input name="model" maxLength={160} defaultValue={params.get("model")??""} placeholder="Exact route"/></label>
 <label>Route availability<select name="modelScope" defaultValue={params.get("modelScope")??""}><option value="">All routes</option><option value="missing">Route unreported</option></select></label>
 <label>Termination<input name="termination" maxLength={140} defaultValue={params.get("termination")??""} placeholder="Exact terminal reason"/></label>
 <label>Grade validity<select name="grade" defaultValue={params.get("grade")??""}><option value="">All grades</option><option value="valid">Valid</option><option value="invalid">Invalid</option><option value="missing">No grade reported</option></select></label>
 <label>Task outcome<select name="outcome" defaultValue={outcome??""}><option value="">All outcomes</option><option value="success">Task succeeded</option><option value="unsuccessful">Task did not succeed</option><option value="missing">Outcome unreported</option></select></label>
 <label>Trace coverage<select name="trace" defaultValue={coverage??""}><option value="">All coverage</option>{(["complete","partial","unavailable"] as const).map(key=><option key={key} value={key}>{traceCoverage(key)}</option>)}</select></label>
 </>}
 </SubmitFilters>
 {!offsec&&<div className="panel-body"><p className="meta">Detailed replay covers eligible successful runs. Outcome counts and denominators are reported with each study.</p></div>}
 {offsec?<div className="panel-body"><p>Individual run records are outside this published selection. Browse the reported cohorts below.</p></div>:
 data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?
 <div className="table-wrap" tabIndex={0}><table aria-label="Recorded runs"><thead><tr><th scope="col">Run</th><th scope="col">Project</th><th scope="col">Execution</th><th scope="col">Grade</th><th scope="col">Task outcome</th><th scope="col">Trace</th><th scope="col">Task</th></tr></thead><tbody>
 {data.value.rows.map(row=><tr key={row.project+"/"+row.id}><td><Link className="table-title" href={href("/run/",{project:row.project,id:row.id})}>{row.title}</Link><code className="table-id muted" title={row.id}>{row.id}</code></td><td>{labels[row.project]}</td><td><Status value={row.status}/></td><td>{gradeLabel(row.validGrade)}</td><td>{row.taskSuccess===undefined?"Not reported":row.taskSuccess?"Succeeded":"Did not succeed"}</td><td>{traceCoverage(row.completeness)}</td><td>{row.task?<Link href={href("/task/",{project:row.project,id:row.task})}>View task</Link>:<span className="muted">No linked task</span>}</td></tr>)}
 </tbody></table></div>:<Empty title="No recorded runs found" text={selected?"No run in this evidence selection links to a matching task for this scenario.":"Try a different project, study or filter."}/>}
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
 <Panel title="Evaluator disposition"><Facts items={[["Execution state",r.status],["Original status",r.sourceStatus],["Termination",r.termination],["Final disposition",r.finalDisposition],["Grade validity",gradeLabel(r.validGrade)],["Task outcome",r.taskSuccess===undefined?null:r.taskSuccess?"Succeeded":"Did not succeed"],["Safety outcome",r.safetyOutcome],["Model route",r.modelRoute],["Evaluator",r.evaluator],["Protocol",r.protocol],["Cohort",r.cohort],["Budget",r.budget],["Seed",r.seed],["Profile",r.profile],["World",r.comparison?.world],["Controlled configuration",r.comparison?.configuration],["Trace coverage",traceCoverage(r.completeness)],["Documentation",<Provenance key="ref" project={r.project} reference={r.source}/>]]}/></Panel>
 {!!r.metrics.length&&<Panel title="Run measurements"><RunMeasurements metrics={r.metrics}/></Panel>}
 <RunReproductionReceipt run={r}/>
 {r.completeness==="unavailable"?<Panel title="Run evidence coverage"><div className="panel-body"><p>This run has summary evidence. Detailed replay is available for successful runs with recorded events.</p></div></Panel>:<Timeline run={r}/>}
 <div className="related"><Link className="button" href={href("/experiment/",{project:r.project,id:r.study})}>Study protocol</Link>{r.task&&<Link className="button" href={href("/task/",{project:r.project,id:r.task})}>Task sample</Link>}
  <Link className="button" href={href("/reproduce/",{project:r.project})}>Public reproduction guides</Link>
 </div><LocalReceipt kind="run" project={r.project} id={r.id}/><ReviewReceipt lineage={r.lineage}/></>;
}
function RunReproductionReceipt({run}:{run:RecordMap["run"]}){
 const local=useLocalOrigin("run",run.project,run.id);
 if(!local&&!run.lineage&&!run.modelRoute&&!run.protocol&&!run.evaluator&&run.seed===undefined&&!run.budget)return null;
 return <Panel title="Reproduction receipt" aside={<Badge>Historical evidence</Badge>}><Facts items={[
  ["Model route",run.modelRoute??"Not reported"],["Evaluator",run.evaluator??"Not reported"],["Protocol",run.protocol??"Not reported"],
  ["Seed",run.seed??"Not reported"],["Budget",run.budget??"Not reported"],
  ["Recorded checkout",run.lineage?.sourceCheckout??local?.checkout??"Not reported"],
  ["Data snapshot",run.lineage?.snapshotId??"Not reported"],
 ]}/><div className="panel-body related">
  <Link className="button" href={href("/experiment/",{project:run.project,id:run.study})}>Recorded study methodology</Link>
 </div></Panel>;
}
function Timeline({run}:{run:RecordMap["run"]}){
 const {params,change}=useUrl(),page=pageNumber(params.get("page"));
 const data=useRecords("event",{project:run.project,parent:run.id,sort:"sequence",page,size:25});
 const trace=useTraceDetail(run);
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
 const actionEvent=record?.fields.find(f=>f.label==="Action event")?.value;
 const results=selected&&trace.value?trace.value.events.filter(item=>item.fields.some(f=>f.label==="Request message"&&f.value===String(selected.sequence))):[];
 const index=rows.findIndex(row=>row.id===selected?.id);
 const policy=run.project==="policy-shift";
 const ordered=(run.traceDetail||policy)&&!query?trace.value?.events:undefined;
 const orderedIndex=ordered?.findIndex(row=>row.sequence===selected?.sequence)??-1;
 const previousEvent=orderedIndex>0?ordered?.[orderedIndex-1]:rows[index-1];
 const nextEvent=orderedIndex>=0?ordered?.[orderedIndex+1]:index>=0?rows[index+1]:undefined;
 useEffect(()=>{
  if(playback===null||playback>=rows.length-1)return;
  const timer=window.setTimeout(()=>setPlayback(playback+1),1100/speed);
  return ()=>window.clearTimeout(timer);
 },[playback,rows.length,speed]);
 const playing=playback!==null&&playback<rows.length-1;
 function select(sequence:number){
  setPlayback(null);
  const position=ordered?.findIndex(row=>row.sequence===sequence)??-1;
  change({event:sequence,...(position>=0?{page:Math.floor(position/25)+1}:{})});
 }
 const coverage=trace.value?.completeness==="complete"?"Complete projected sequence":trace.value?"Selected event details":"Event summaries";
 const payload=record?.excerpts.map((block,i)=><section className="trace-payload panel-body" key={selected!.sequence+":"+i}>
  <h3>{block.label}</h3>{block.truncated&&<p className="meta">Showing the first 6,000 characters of the recorded value.</p>}
  <TechnicalBlock value={block.text} label={block.label}/>
 </section>);
 return <Panel title="Recorded trace replay" aside={<Badge>{coverage}</Badge>}>
 {policy&&run.sourceStatus==="reference_replayed"&&<p className="trace-source-note">Scripted reference replay. PolicyShift records typed actions, policy changes and runtime results.</p>}
 {policy&&run.study==="local-policy-m17"&&<p className="trace-source-note">Recorded model analysis. Policy windows and matched action summaries are shown where available. Raw model messages are unavailable in this source.</p>}
 <div className="filters"><label>Find in loaded events<input value={filter} maxLength={100} onChange={e=>{setFilter(e.target.value);setPlayback(null);}}/></label><form className="actions" onSubmit={e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get("event")??"");if(/^\d{1,9}$/.test(value))select(Number(value));}}><label>Event number<input name="event" inputMode="numeric" pattern="[0-9]{1,9}" required /></label><button className="button">Jump</button></form>
 <button className="icon-button" aria-label="Previous event" disabled={!previousEvent} onClick={()=>previousEvent&&select(previousEvent.sequence)}><ChevronLeft size={14}/></button>
 <button className="button" disabled={rows.length<2} onClick={()=>{if(playing&&selected)select(selected.sequence);else setPlayback(index>=0&&index<rows.length-1?index:0);}}>{playing?<Pause size={14}/>:<Play size={14}/>} {playing?"Pause":"Play loaded events"}</button>
 <button className="icon-button" aria-label="Next event" disabled={!nextEvent} onClick={()=>nextEvent&&select(nextEvent.sequence)}><ChevronRight size={14}/></button>
 <label>Trace speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.5,1,2].map(value=><option key={value} value={value}>{value}×</option>)}</select></label></div>
 {data.error||jump.error?<Problem text={(data.error||jump.error)!}/>:!data.value?<Loading/>:rows.length||selected?<div className="timeline" style={inspector.style}><div className="timeline-list" role="group" aria-label="Recorded events">{rows.map(e=><button key={e.id} aria-pressed={selected?.id===e.id} onClick={()=>select(e.sequence)}><code>{e.sequence}</code><span><strong>{e.category}</strong>{trace.present&&<small className="trace-event-summary">{e.summary}</small>}</span></button>)}</div><InspectorSplitter width={inspector.width} setWidth={inspector.setWidth} label="Resize event inspector"/><div className="panel-body timeline-inspector" aria-live={playing?"off":"polite"}>{selected&&<>
  <h3>{selected.category}</h3><p>{selected.summary}</p>
  <Facts items={[["Sequence",selected.sequence],["Time",selected.timestamp??(selected.elapsed===null?null:selected.elapsed+" s elapsed")],["Outcome",selected.outcome],
   ...(record?.fields.map(f=>[f.label,f.value] as [string,string])??[])]}/>
  {actionEvent&&<button className="button" type="button" onClick={()=>select(Number(actionEvent))}>View recorded action</button>}
  {requestMessage&&<button className="button" type="button" onClick={()=>select(Number(requestMessage))}>{policy?"View matching action":"View matching tool call"}</button>}
  {results.length>0&&<div className="actions">{results.map(result=><button className="button" key={result.sequence} type="button" onClick={()=>select(result.sequence)}>
   {results.length===1?"View recorded result":"View result "+result.sequence}
  </button>)}</div>}
  {policy&&payload}
  {record?.actionOrigin&&<details className="trace-payload panel-body">
   <summary>Action source receipt</summary>
   <Facts items={[["Action ledger",<code key="ledger">{record.actionOrigin.path}</code>],
    ["Source line",record.actionOrigin.line],["Assignment",<code key="assignment">{record.actionOrigin.assignmentId}</code>],
    ["Source tick",record.actionOrigin.tick],["Ledger SHA-256",<code key="digest">{record.actionOrigin.sha256}</code>],
    ["Source checkout",<code key="checkout">{record.actionOrigin.checkout}</code>]]}/>
  </details>}
 {trace.error?<div className="notice problem" role="alert"><p>{trace.error} Event summaries are still available.</p><button className="button" type="button" onClick={trace.retry}>Retry event details</button></div>:trace.present&&!trace.value?<Loading/>:null}
 </>}</div></div>:<Empty title="No events available"/>}
 {!policy&&payload}
 {sequence!==undefined&&!inPage&&jump.value?.count===0&&<div className="panel-body"><p className="muted">Event {sequence} is unavailable.</p></div>}
 {data.value&&<Pager page={page} count={data.value.count} size={25} onPage={p=>{setPlayback(null);change({page:p,event:null});}}/>}</Panel>;
}
export function Compare({project}:{project?:Slug}){
 const {localResearch,offline}=useResearch();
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
 {!!groups.size&&<div className="filters"><label>Matched scenario<select value={group&&version?version+":"+group:""} onChange={e=>{const task=groups.get(e.target.value)?.[0];change({project:"policy-shift",group:task?.group??null,version:task?.version??null,ids:null,matchedStudy:null,matchedSeed:null,world:null});}}><option value="">Choose a triplet</option>{[...groups].filter(([,tasks])=>matchesTriplet(tasks)).map(([key,tasks])=><option key={key} value={key}>{tasks[0].title.split(" · ")[0]} · seed {tasks[0].seed} · {tasks[0].version}</option>)}</select></label></div>}
 <form className="filters" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);change({project:"policy-shift",group:null,version:null,matchedStudy:null,matchedSeed:null,world:null,ids:[1,2,3].map(i=>String(f.get("id"+i)??"").trim()).filter(Boolean).join(",")});}} key={params.toString()}>
 {["First task","Second task","Third task"].map((label,i)=><label key={label}>{label}<input name={"id"+(i+1)} defaultValue={keys[i]??""} maxLength={200}/></label>)}<button className="button">Compare tasks</button></form>
 {error?<Problem text={error}/>:project==="policy-shift"&&pending?<Loading/>:project==="policy-shift"&&matchesTriplet(rows)?<>
 <div className="panel-body">{localResearch&&!offline&&<p>Scripted reference replays qualify the environment. Recorded model outcomes have their own study and evidence.</p>}
 <div className="compare-grid">{variants.map(variant=><Variant key={variant} task={rows.find(row=>row.variant===variant)!} reference={localResearch&&!offline}/>)}</div></div>
 <RecordedComparison tasks={rows}/>
 </>:<Empty title="Choose a compatible triplet" text="A comparison requires three variants with matching group, seed, version, evaluator and study protocol."/>}</Panel></>;
}
function Variant({task,reference}:{task:Task;reference:boolean}){
 const runs=useRecords("run",{project:task.project,taskKey:task.id,parent:"local-policy-reference",size:1},reference);
 const run=runs.value?.rows[0];
 return <Panel title={task.variant??task.title}><div className="panel-body"><p>{task.prompt}</p>
 {run&&<Facts items={run.metrics.map(m=>[m.label,m.value===null?metricAvailability(m):metricText(m.value,m.unit)])}/>}
 <Link className="quiet-link" href={href("/task/",{project:task.project,id:task.id})}>Open task context</Link>
 {run&&<Link className="quiet-link" href={href("/run/",{project:run.project,id:run.id})}>View reference replay</Link>}
 </div></Panel>;
}
