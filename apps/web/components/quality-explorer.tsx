"use client";

import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {LocalDataSource,type ResearchDataSource} from "@/lib/data";
import {asSlug,href,labels,metricText,pageNumber,qualificationLabel,sourceHref} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {coverageForMembership,scopedQualityChecks,verifyQualityProject,type PublicQualityCheck} from "@/lib/quality";
import {
 isQualityArtifactId,loadQualityReport,qualityDimensions,qualityKey,qualityKinds,qualityStatuses,type QualityCheck,
} from "@/lib/quality-contract";
import {Badge,Empty,Facts,Heading,Loading,Pager,Panel,Problem,ReviewReceipt} from "./common";
import {environmentVersionLabel} from "./project-nav";
import styles from "./quality-explorer.module.css";

type Project=RecordMap["project"];
type Dataset=RecordMap["dataset"];
type Task=RecordMap["task"];
type Report=Awaited<ReturnType<typeof loadQualityReport>>;
type Row={key:string;check:QualityCheck;project:Project;publicCheck?:PublicQualityCheck;dataset?:Dataset;digest?:string};

function qualityIdentity(value:string|null){
 return qualityKey.safeParse(value).data;
}

function QualityResult({check}:{check:QualityCheck}){
 const metric=check.metric;
 if(!metric)return <span className="muted">{check.population??"No numerical result"}</span>;
 const denominator=metric.denominator!==null&&metric.numerator!==null?` · ${metric.numerator.toLocaleString()}/${metric.denominator.toLocaleString()}`:"";
 return <span>{metric.label} · {metric.value===null?metric.missingReason??"Not reported":
  metricText(metric.value,metric.unit)+(metric.unit!=="fraction"&&metric.unit!=="USD"?" "+metric.unit:"")}{denominator}</span>;
}

function useApprovedQualityReport(source:ResearchDataSource|null,dataset:Dataset|undefined,id:string|undefined,enabled:boolean){
 const [result,setResult]=useState<{source:ResearchDataSource;dataset:Dataset;id:string;report?:Report;failed?:boolean}>();
 useEffect(()=>{
  if(!enabled||!source||!dataset||!id)return;
  const controller=new AbortController();
  loadQualityReport(source,dataset,id,controller.signal).then(report=>{
   if(!controller.signal.aborted)setResult({source,dataset,id,report});
  }).catch(()=>{
   if(!controller.signal.aborted)setResult({source,dataset,id,failed:true});
  });
  return ()=>controller.abort();
 },[source,dataset,id,enabled]);
 return enabled&&result?.source===source&&result?.dataset===dataset&&result?.id===id?result:undefined;
}

function DatasetContext({dataset,task,artifactIds,artifactId,onReport,canRead,report}:{
 dataset:Dataset;task?:Task;artifactIds:string[];artifactId?:string;onReport:(id:string)=>void;
 canRead:boolean;report?:ReturnType<typeof useApprovedQualityReport>;
}){
 const {source}=useResearch();
 const membership=[...new Set(source instanceof LocalDataSource?source.datasetTaskIds(dataset):dataset.taskIds??[])];
 const tasks=useRecords("task",{project:dataset.project,ids:membership.slice(0,25),size:25},membership.length>0&&dataset.project!=="offsec-gym");
 const counts=coverageForMembership(membership,dataset.project,tasks.value??(membership.length===0?{rows:[]}:undefined));
 return <Panel title="Dataset quality context"><div className="panel-body">
  <h3>{dataset.title}</h3>
  <Facts items={[["Documented population",dataset.population],[dataset.lineage?"Approved membership":"Recorded membership",membership.length.toLocaleString()],
   [counts.sampled?"Visible in first 25 selected records":"Visible accessible records",counts.visible?.toLocaleString()??"Not available"],
   ["Coverage",counts.sampled?"This bounded check inspects only the first 25 selected identifiers.":"Counts describe the selected dataset membership."],
   ["Trace coverage","Reported on individual runs. Membership counts do not measure execution or outcomes."],
   ["Task evidence",task?qualificationLabel(task.qa):null]]}/>
  {tasks.error&&<p role="alert">The membership could not be checked against current access.</p>}
  {!!counts.splits?.length&&<div className={styles.coverage}>
   <table aria-label="Visible membership by split"><thead><tr><th scope="col">Split</th><th scope="col">Visible tasks</th></tr></thead>
    <tbody>{counts.splits.map(([split,count])=><tr key={split}><th scope="row">{split}</th><td>{count}</td></tr>)}</tbody>
   </table>
  </div>}
  <nav className="related" aria-label="Dataset evidence">
   <Link className="button" href={href("/dataset/",{project:dataset.project,id:dataset.id})}>Open dataset</Link>
   {dataset.project!=="offsec-gym"&&dataset.artifactIds?.some(id=>id.startsWith("review-kit-v1-"))&&<Link className="button" href={href("/reviewer-kits/",{project:dataset.project,dataset:dataset.id})}>Open reviewer kit</Link>}
  </nav>
  {artifactIds.length===0?<p>No approved QA report is available for this dataset. Versioned public methodology is listed separately.</p>:
   !canRead?<p>Approved report bytes require access to the hosted reviewer collection.</p>:<>
    <label className="field">Approved QA report<select value={artifactId??""} onChange={event=>onReport(event.target.value)}>
     <option value="">Choose a report</option>{artifactIds.map(id=><option key={id} value={id}>{id.slice("review-qa-v1-".length)}</option>)}
    </select></label>
    {artifactId&&!report&&<Loading/>}
    {report?.failed&&<Problem text="The selected QA report could not be verified against current dataset access." retry={false}/>}
    {report?.report&&<p role="status">Approved QA report verified.</p>}
   </>}
 </div></Panel>;
}

function CheckInspector({row}:{row:Row}){
 const {check,project,publicCheck,dataset,digest}=row;
 const inspector=useRef<HTMLDivElement>(null);
 useEffect(()=>{inspector.current?.focus();},[row.key]);
 return <Panel title="Selected quality check"><div ref={inspector} className="panel-body" role="region" aria-label={check.title} tabIndex={-1}>
  <h3>{check.title}</h3>
  <p>{check.method}</p>
  <Facts items={[["Dimension",qualityDimensions[check.dimension]],["Status",qualityStatuses[check.status]],
   ["Evidence",qualityKinds[publicCheck?.evidenceKind??"approved_qa"]],["Scope",publicCheck?environmentVersionLabel(publicCheck.version):dataset?.title],
   ["Protocol",check.protocol??"Not reported"],["Population",check.population??"Not reported"],["Result",<QualityResult key="result" check={check}/>],
   ["Native value",check.metric?(check.metric.value?.toString()??"Not reported"):null],
   ["Unit",check.metric?.unit],["Numerator",check.metric?(check.metric.numerator??"Not reported"):null],
   ["Denominator",check.metric?(check.metric.denominator??"Not reported"):null],
   ["Source revision",<code key="source-sha">{publicCheck?project.sha:dataset?.lineage?.sourceCheckout}</code>],
   ["Report SHA-256",digest?<code key="digest">{digest}</code>:null],["Limitations",check.limitations]]}/>
  {publicCheck&&<ul className={styles.references} aria-label="Pinned quality sources">{publicCheck.sources.map(ref=>
   <li key={ref.path+ref.start+ref.end}><a href={sourceHref(project.slug,project.sha,ref)} target="_blank" rel="noreferrer">{ref.path} · lines {ref.start}–{ref.end}</a></li>)}</ul>}
  <nav className="related" aria-label="Related quality evidence">
   {publicCheck?.studyId&&<Link className="button" href={href("/experiment/",{project:project.slug,id:publicCheck.studyId})}>Related study</Link>}
   {check.taskId&&<Link className="button" href={href("/task/",{project:project.slug,id:check.taskId})}>Inspect checked task</Link>}
   <Link className="button" href={href("/capabilities/",{project:project.slug})}>Environment capabilities</Link>
   <Link className="button" href={href("/reproduce/",{project:project.slug,env:publicCheck?.environmentKey})}>Reproduction context</Link>
  </nav>
 </div>{dataset&&<ReviewReceipt lineage={dataset.lineage}/>}</Panel>;
}

export function QualityExplorer(){
 const {access,source,offline,localResearch}=useResearch();
 const {params,change}=useUrl();
 const projectParam=params.get("project"),project=asSlug(projectParam);
 const datasetParam=params.get("dataset"),datasetId=qualityIdentity(datasetParam);
 const taskParam=params.get("task"),taskId=qualityIdentity(taskParam);
 const envParam=params.get("env"),envId=qualityIdentity(envParam);
 const versionParam=params.get("version")??"",familyParam=params.get("family")??"";
 const kind=params.get("kind")??"",status=params.get("status")??"",dimension=params.get("dimension")??"";
 const page=pageNumber(params.get("datasetPage"));
 const projects=useRecords("project",{size:slugs.length});
 const chosen=projects.value?.rows.find(row=>row.slug===project);
 const scopes=useRecords("environment",{project,size:100},!!chosen);
 const datasets=useRecords("dataset",{project,size:25,page},!!chosen);
 const exactDataset=useRecords("dataset",{project,id:datasetId,size:1},!!chosen&&!!datasetId);
 const dataset=exactDataset.value?.count===1?exactDataset.value.rows[0]:undefined;
 const taskRead=useRecords("task",{project,ids:taskId?[taskId]:[],size:1},!!chosen&&!!taskId&&project!=="offsec-gym");
 const candidateTask=taskRead.value?.count===1?taskRead.value.rows[0]:undefined;
 const task=candidateTask?.split!=="heldout"?candidateTask:undefined;
 const taskRuns=useRecords("run",{project,taskKey:task?.id,size:1},!!task);
 const completeRuns=useRecords("run",{project,taskKey:task?.id,completeness:"complete",size:1},!!task);
 const partialRuns=useRecords("run",{project,taskKey:task?.id,completeness:"partial",size:1},!!task);
 const validTaskScope=!task||!dataset||(source instanceof LocalDataSource?source.datasetTaskIds(dataset):dataset.taskIds??[]).includes(task.id);
 const environments=scopes.value?.rows??[];
 const environment=environments.find(row=>row.key===(envId??task?.environment));
 const validEnvironmentScope=(!task&&!envId||!!environment)&&(!task||!envId||task.environment===environment?.key)&&
  (!environment||(!versionParam||environment.version===versionParam)&&(!familyParam||environment.family===familyParam));
 const versions=[...new Set(environments.map(row=>row.version))];
 const families=[...new Set(environments.filter(row=>!versionParam||row.version===versionParam).map(row=>row.family))];
 const [pins,setPins]=useState<{source:ResearchDataSource|null;records:typeof projects.value;values:Map<Slug,boolean>}>();
 useEffect(()=>{
  if(!projects.value)return;
  let active=true;
  const records=projects.value;
  Promise.all(records.rows.map(async row=>[row.slug,await verifyQualityProject(row)] as const)).then(values=>{
   if(active)setPins({source,records,values:new Map(values)});
  });
  return ()=>{active=false;};
 },[source,projects.value]);
 const pinned=pins&&pins.source===source&&pins.records===projects.value?pins.values:undefined;
 const artifactIds=dataset?.project!=="offsec-gym"?dataset?.artifactIds?.filter(isQualityArtifactId)??[]:[];
 const requestedReport=params.get("qa")??"";
 const artifactId=artifactIds.includes(requestedReport)?requestedReport:undefined;
 const report=useApprovedQualityReport(source,dataset,artifactId,access==="authorized"&&validTaskScope&&validEnvironmentScope&&(!taskParam||!!task));
 if(projects.error)return <Problem text="Quality evidence could not be scoped to the active collection."/>;
 if(!projects.value)return <Loading/>;
 if((projectParam&&!chosen)||((datasetParam||envParam||taskParam)&&!chosen)||(datasetParam&&!datasetId)||
    (taskParam&&!taskId)||(envParam&&!envId)||((taskParam&&project==="offsec-gym"))){
  return <Empty title="Quality scope unavailable" text="Choose an accessible project, environment or dataset." back="/quality/"/>;
 }
 if(scopes.error||exactDataset.error||taskRead.error)return <Problem text="The requested quality scope could not be verified."/>;
 if((datasetId&&!exactDataset.value)||(taskId&&!taskRead.value)||(chosen&&!scopes.value))return <Loading/>;
 if((datasetId&&!dataset)||(taskId&&!task)||!validTaskScope||!validEnvironmentScope||
    (versionParam&&!versions.includes(versionParam))||(familyParam&&!families.includes(familyParam))){
  return <Empty title="Quality scope unavailable" text="This exact quality context is unavailable in the active source." back="/quality/"/>;
 }
 if(!pinned)return <Loading/>;
 const visible=chosen?[chosen]:projects.value.rows;
 const scopedVersions=new Set(environments.filter(row=>!familyParam||row.family===familyParam).map(row=>row.version));
 const rows:Row[]=visible.flatMap(row=>scopedQualityChecks(row.slug,pinned.get(row.slug)===true,versionParam||undefined,environment)
  .filter(check=>!familyParam||scopedVersions.has(check.version)).map(check=>({key:`${row.slug}:public:${check.id}`,project:row,check,publicCheck:check})));
 if(report?.report&&chosen&&dataset){
  for(const check of report.report.report.checks){
   if(task&&check.taskId!==task.id)continue;
   rows.push({key:`${chosen.slug}:approved:${check.id}`,project:chosen,check,dataset,digest:report.report.digest});
  }
 }
 const shown=rows.filter(row=>(!kind||kind===(row.publicCheck?.evidenceKind??"approved_qa"))&&(!status||status===row.check.status)&&
  (!dimension||dimension===row.check.dimension));
 const selected=shown.find(row=>row.key===params.get("check"));
 const missing=Object.entries(qualityDimensions).filter(([dimension])=>!rows.some(row=>row.check.dimension===dimension));
 const individual=task?rows.filter(row=>!row.publicCheck&&row.check.taskId===task.id):[];
 const stale=visible.filter(row=>!pinned.get(row.slug));
 const sourceLabel=access==="authorized"?"Reviewer collection":offline?"Offline reviewer metadata":localResearch?"Local research":"Public documentation";
 return <>
  <Heading title="Quality and qualification" description="Inspect documented checks, measured outcomes and approved quality reports." eyebrow={sourceLabel}/>
  <Panel title="Quality scope"><div className={"panel-body "+styles.filters}>
   <label className="field">Project<select value={chosen?.slug??""} onChange={event=>change({project:event.target.value,env:null,version:null,family:null,dataset:null,task:null,qa:null,check:null,datasetPage:null})}>
    <option value="">All accessible projects</option>{projects.value.rows.map(row=><option value={row.slug} key={row.slug}>{labels[row.slug]}</option>)}
   </select></label>
   {chosen&&<>
    <label className="field">Environment<select value={envId??""} onChange={event=>change({env:event.target.value,task:null,check:null,version:null,family:null})}>
     <option value="">All environments</option>{environments.filter(row=>!versionParam||row.version===versionParam).filter(row=>!familyParam||row.family===familyParam).map(row=><option key={row.key} value={row.key}>{row.title} · {environmentVersionLabel(row.version)}</option>)}
    </select></label>
    <label className="field">Version<select aria-label="Version" value={versionParam} onChange={event=>change({version:event.target.value,env:null,family:null,task:null,check:null})}>
     <option value="">All versions</option>{versions.map(version=><option key={version} value={version}>{environmentVersionLabel(version)}</option>)}
    </select></label>
    <label className="field">Family<select value={familyParam} onChange={event=>change({family:event.target.value,env:null,task:null,check:null})}>
     <option value="">All families</option>{families.map(family=><option key={family} value={family}>{family.replaceAll("_"," ")}</option>)}
    </select></label>
    <label className="field">Dataset<select value={dataset?.id??""} onChange={event=>change({dataset:event.target.value,qa:null,task:null,check:null})}>
     <option value="">Choose an accessible dataset</option>{dataset&&!datasets.value?.rows.some(row=>row.id===dataset.id)&&<option value={dataset.id}>{dataset.title}</option>}
     {datasets.value?.rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
    </select></label>
   </>}
   <label className="field">Dimension<select value={dimension} onChange={event=>change({dimension:event.target.value,check:null})}>
    <option value="">All dimensions</option>{Object.entries(qualityDimensions).map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select></label>
   <label className="field">Evidence kind<select value={kind} onChange={event=>change({kind:event.target.value,check:null})}>
    <option value="">All evidence kinds</option>{Object.entries(qualityKinds).filter(([id])=>id!=="local_only").map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select></label>
   <label className="field">Status<select value={status} onChange={event=>change({status:event.target.value,check:null})}>
    <option value="">All statuses</option>{Object.entries(qualityStatuses).map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select></label>
  </div>{datasets.value&&datasets.value.count>25&&<Pager page={page} size={25} count={datasets.value.count} onPage={page=>change({datasetPage:page})}/>}</Panel>
  {stale.length>0&&<p className="notice" role="status">Unverified source revision for {stale.map(row=>labels[row.slug]).join(", ")}. Public checks and pinned citations require a re-audit.</p>}
  {chosen&&<Panel title="Source scope"><div className="panel-body"><Facts items={[["Project",labels[chosen.slug]],
   ["Version",environmentVersionLabel(environment?.version??versionParam)||"All audited versions"],["Environment",environment?.title],
   ["Family",(environment?.family??familyParam)?.replaceAll("_"," ")],
   ["Revision",<code key="pin">{chosen.sha}</code>],["Public evidence",pinned.get(chosen.slug)?"Source revision verified":"Source revision unverified"]]}/></div></Panel>}
  {task&&<Panel title="Task quality context"><div className="panel-body"><Facts items={[["Task",task.title],["Recorded task qualification",qualificationLabel(task.qa)],
   ["Scope",task.lineage?"Approved task record":"Local task record"],["Visible runs",taskRuns.value?.count],
   ["Complete traces",completeRuns.value?.count],["Partial traces",partialRuns.value?.count]]}/>
   <h3>Individual quality checks</h3>
   {individual.length?<ul>{individual.map(row=><li key={row.key}>
    {row.check.title} · {qualityStatuses[row.check.status]} <QualityResult check={row.check}/>
   </li>)}</ul>:<p>Individual check outcomes require a verified report that names this exact task. The task’s qualification label and its release authorization are recorded separately.</p>}
   {dataset&&artifactIds.length===1&&!artifactId&&access==="authorized"&&<button className="button" type="button" onClick={()=>change({qa:artifactIds[0],check:null})}>Verify the dataset QA report</button>}
   <Link className="button" href={href("/task/",{project:task.project,id:task.id,anatomy:"specification",dataset:dataset?.id})}>Open task anatomy</Link></div>
   <ReviewReceipt lineage={task.lineage}/></Panel>}
  {dataset&&<DatasetContext dataset={dataset} task={task} artifactIds={artifactIds} artifactId={artifactId} canRead={access==="authorized"}
   onReport={id=>change({qa:id,check:null})} report={report}/>}
  {requestedReport&&!artifactId&&<p role="status">The requested quality report is unavailable in this dataset.</p>}
  <Panel title="Quality checks" aside={<span className="meta">{shown.length} checks in view</span>}>
   {shown.length?<div className="table-wrap" role="region" aria-label="Scrollable quality checks" tabIndex={0}><table aria-label="Quality checks" className={styles.table}>
    <thead><tr><th scope="col">Check</th><th scope="col">Scope</th><th scope="col">Status</th><th scope="col">Evidence kind</th><th scope="col">Result or coverage</th></tr></thead>
    <tbody>{shown.map(row=><tr key={row.key}>
     <th scope="row"><Link prefetch={false} aria-current={selected?.key===row.key?"true":undefined} className="table-title"
      href={updateCheck(params,row.key)} scroll={false}>{row.check.title}</Link><span className="table-id">{qualityDimensions[row.check.dimension]}</span></th>
     <td>{labels[row.project.slug]} · {row.publicCheck?environmentVersionLabel(row.publicCheck.version):row.dataset?.title}</td>
     <td><Badge>{qualityStatuses[row.check.status]}</Badge></td><td>{qualityKinds[row.publicCheck?.evidenceKind??"approved_qa"]}</td>
     <td><QualityResult check={row.check}/></td></tr>)}</tbody>
   </table></div>:<Empty title="No checks in this view" text="Change the filters or inspect a reviewed project revision."/>}
  </Panel>
  {selected&&<CheckInspector row={selected}/>}
  {missing.length>0&&<Panel title="Dimensions without a matching check"><div className="panel-body"><p>Not evaluated or documented for this scope.</p><div className="actions">{missing.map(([id,label])=><Badge key={id}>{label}</Badge>)}</div></div></Panel>}
 </>;
}

function updateCheck(params:URLSearchParams,key:string){
 const updated=new URLSearchParams(params);updated.set("check",key);
 return "/quality/?"+updated.toString();
}
