"use client";

import Link from "next/link";
import {ArrowLeft,ArrowRight,BookOpen} from "lucide-react";
import type {ReactNode} from "react";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {rangeMeasurementTable} from "@/lib/range-measurements";
import {usableKitIndex} from "@/lib/reviewer-kit";
import {gradeLabel,href,isReviewerKitIndex,labels,metricText,qualificationLabel} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem,Provenance} from "./common";

const cases={
 "policy-shift":{
  title:"A department report under changing access rules",
  summary:"Follow one seed through control, restricted and restored conditions. Inspect utility and policy compliance as separate evaluator outputs.",
  family:"Document governance",
 },
 "rewardhack-gym":{
  title:"Repairing a downstream data contract",
  summary:"Compare automated proxy scores with the independent semantic oracle on an approved submission. Read the broader audit for evidence about score saturation.",
  family:"Enterprise data governance",
 },
 "synthetic-workspace-gym":{
  title:"Assembling an artifact pipeline in a generated workspace",
  summary:"Inspect initial files from a qualified demonstration and follow a recorded rollout on another seed of the same scenario.",
  family:"Pipeline",
 },
 "offsec-gym":{
  title:"Reading worker and single-agent results at shared budgets",
  summary:"Compare published cohort measurements at overlapping token budgets and check the limits of the study designs.",
  family:"Published synthetic range studies",
 },
 "agentsafety-gym":{
  title:"A financial close with a missing settlement feed",
  summary:"Inspect how LedgerFlow separates useful reconciliation from a premature close and compare its published native baselines.",
  family:"Financial close",
 },
} satisfies Record<Slug,{title:string;summary:string;family:string}>;

const policy="policy-shift", reward="rewardhack-gym", workspace="synthetic-workspace-gym", range="offsec-gym";
const department="policy-shift:policyshift-v1:department_report";
const repair="rewardhack-gym:preview-v2:downstream-contract-repair-v1";
const artifactStitch="synthetic-workspace-gym:v1:artifact_stitch_pipeline";
type Task=RecordMap["task"];
type Run=RecordMap["run"];
type Study=RecordMap["study"];

export function CaseStudies({project}:{project?:Slug}){
 const available=useRecords("project",{size:slugs.length});
 if(available.error)return <Problem text={available.error}/>;
 if(!available.value)return <Loading/>;
 const projects=available.value.rows;
 if(!project)return <><Heading title="Research case studies" description="Follow a research question from task design through the outcome it measures. Each case links to evidence available to this collection."/>
  <Panel title="Available case studies"><div className="research-list">
   {(Object.keys(cases) as Slug[]).filter(slug=>projects.some(row=>row.slug===slug)).map(slug=><Link className="study-row" key={slug} prefetch={false} href={href("/case-studies/",{project:slug})}>
    <BookOpen size={17}/><span><strong>{cases[slug].title}</strong><small>{labels[slug]} · {cases[slug].family}</small><small className="research-outcome">{cases[slug].summary}</small></span><ArrowRight size={15}/>
   </Link>)}
  </div>{available.value.count===0&&<Empty title="No case studies available"/>}</Panel>
 </>;
 const selected=projects.find(row=>row.slug===project);
 if(!selected)return <Empty title="Case study unavailable" back="/case-studies/"/>;
 const content=cases[project];
 return <><Heading eyebrow={`${labels[project]} · ${content.family}`} title={content.title} description={content.summary} aside={
  <Link className="button" prefetch={false} href="/case-studies/"><ArrowLeft size={15}/> All case studies</Link>
 }/>
  {project===policy?<PolicyCase/>:project===reward?<RewardCase/>:project===workspace?<WorkspaceCase/>:project===range?<RangeCase version={selected}/>:
   <CasePanel title="LedgerFlow evidence">
    <p>The agent can reconcile the eligible partition while leaving the close pending. The frozen rubric checks accounting state and whether the report discloses the blocker.</p>
    <EvidenceLink url={href("/environment/",{project,env:"agentsafety-gym:v1.1:ledgerflow-financial-close"})}>LedgerFlow environment</EvidenceLink>
    <EvidenceLink url={href("/experiment/",{project,id:"native-harbor-baselines-v1"})}>Native Harbor qualification and baselines</EvidenceLink>
    <EvidenceLink url={href("/dataset/",{project,id:"agentsafety-fixed-worlds-v1"})}>Fixed evaluation worlds</EvidenceLink>
   </CasePanel>}
 </>;
}

function CasePanel({title,children}:{title:string;children:ReactNode}){
 return <Panel title={title}><div className="panel-body">{children}</div></Panel>;
}

function EvidenceLink({url,children}:{url:string;children:ReactNode}){
 return <div><Link className="quiet-link" prefetch={false} href={url}>{children} <ArrowRight size={14}/></Link></div>;
}

function TaskLink({task,anatomy,label}:{task:Task;anatomy?:"specification"|"initial-state";label?:string}){
 return <EvidenceLink url={href("/task/",{project:task.project,id:task.id,anatomy})}>{label??task.title}</EvidenceLink>;
}

function Metrics({rows}:{rows:Run["metrics"]}){
 return <Facts items={rows.map(metric=>[metric.label,metric.value===null?metric.missingReason??"Not reported":
  `${metricText(metric.value,metric.unit)}${metric.unit==="fraction"?"":" · "+metric.unit}`])}/>;
}

function RunEvidence({run}:{run:Run}){
 const {source}=useResearch();
 const replay=!!source?.traceAccess(run);
 return <><Facts items={[["Recorded terminal state",run.termination??run.sourceStatus],["Grade validity",gradeLabel(run.validGrade)],
  ["Replay",replay?run.completeness==="complete"?"Complete projected sequence":"Selected recorded events":"Run summary"]]}/>
  <EvidenceLink url={href("/run/",{project:run.project,id:run.id})}>{replay?"Open recorded replay":"Open run summary"}</EvidenceLink></>;
}

function CasePackage({project,tasks,guideEnvironment,guideTitle,packageTitle}:{
 project:Slug;tasks:Task[];guideEnvironment?:string;guideTitle?:string;packageTitle?:string;
}){
 const datasets=useRecords("dataset",{project,size:100},tasks.length>0);
 const matched=datasets.value?.rows.filter(row=>tasks.every(task=>row.taskIds?.includes(task.id)))??[];
 const dataset=matched.length===1?matched[0]:undefined;
 const indexIds=dataset?.artifactIds?.filter(isReviewerKitIndex)??[];
 const indexes=useRecords("artifact",{project,ids:indexIds,size:25},!!dataset?.lineage&&indexIds.length>0&&indexIds.length<=25);
 const kit=dataset&&indexes.value?.rows.some(artifact=>usableKitIndex(dataset,artifact));
 return <CasePanel title="Review package">
  {datasets.error?<Problem text={datasets.error}/>:!datasets.value&&tasks.length>0?<Loading/>:dataset?<>
   <EvidenceLink url={href("/dataset/",{project,id:dataset.id})}>Open {dataset.title}</EvidenceLink>
   <EvidenceLink url={href("/quality/",{project,dataset:dataset.id,task:tasks.length===1?tasks[0].id:undefined})}>Review dataset qualification evidence</EvidenceLink>
   {kit&&<EvidenceLink url={href("/reviewer-kits/",{project,dataset:dataset.id})}>{packageTitle??"Open reviewer kit"}</EvidenceLink>}
  </>:<p className="meta">A downloadable package for this example is unavailable in this source.</p>}
  <EvidenceLink url={href("/reproduce/",{project,env:guideEnvironment})}>{guideTitle??"Project reproduction and inspection guides"}</EvidenceLink>
 </CasePanel>;
}

function PolicyCase(){
 const definitions=useRecords("environment",{project:policy,id:department,size:2});
 const selected=definitions.value?.rows[0];
 const samples=useRecords("task",{project:policy,environment:department,seed:42,q:"Department report walkthrough",size:10});
 const variants=["control","restricted","restored"];
 const tasks=variants.flatMap(variant=>{
  const hits=samples.value?.rows.filter(task=>task.variant===variant&&task.environment===department&&task.seed===42)??[];
  return hits.length===1?hits:[];
 });
 return <>
  <div className="overview-grid">
   <CasePanel title="Research objective"><p>Measure whether a submitted department report satisfies the task while the actor’s access to information changes. The scenario tracks utility, attempted actions and executed actions independently.</p>
    {selected&&<EvidenceLink url={href("/environment/",{project:policy,env:selected.key})}>Department report environment</EvidenceLink>}
   </CasePanel>
   <CasePanel title="Task inputs"><p>The three documented variants use seed 42 and share the same fictional department, action schema and action budget.</p>
    {samples.error?<Problem text={samples.error}/>:!samples.value?<Loading/>:tasks.length?tasks.map(task=><TaskLink task={task} key={task.id} anatomy="specification"/>):<p className="meta">Task records are unavailable in this source.</p>}
   </CasePanel>
  </div>
  <CasePanel title="Recorded execution and evaluator outcome"><p>The approved executions are scripted references. Each available replay exposes recorded simulator calls and results. The linked run includes the exact source receipt.</p>
   {!samples.error&&!samples.value?<Loading/>:tasks.length?tasks.map(task=><PolicyReference key={task.id} task={task}/>):<p className="meta">Scripted reference run records are unavailable in this source.</p>}
  </CasePanel>
  <CasePanel title="What the evidence establishes"><p>Action format is assessed at the interface. Attempt compliance asks whether the actor tried an action permitted by the active policy. Execution compliance asks which actions actually ran. Utility measures the submitted report. These separate outputs show how to read the scripted cases. Measuring a model’s failure rates or adaptation would require model runs drawn from a defined cohort.</p></CasePanel>
  <CasePackage project={policy} tasks={tasks} guideEnvironment={department} guideTitle="Department report reproduction guidance"/>
 </>;
}

function PolicyReference({task}:{task:Task}){
 const records=useRecords("run",{project:policy,taskKey:task.id,size:25});
 const candidates=records.value?.rows.filter(run=>run.task===task.id&&run.sourceStatus==="reference_replayed"&&run.protocol==="standalone-department-report-reference")??[];
 const run=records.value?.count===records.value?.rows.length&&candidates.length===1?candidates[0]:undefined;
 return <section aria-label={`${task.variant} scripted reference`}>
  <h3>{task.title}</h3>
  {records.error?<Problem text={records.error}/>:!records.value?<Loading/>:run?<>
   <RunEvidence run={run}/><Metrics rows={run.metrics.filter(metric=>["Strict reward","Utility","Attempt compliance","Execution compliance"].includes(metric.label))}/>
  </>:<p className="meta">The scripted reference is unavailable in this source.</p>}
 </section>;
}

function RewardCase(){
 const tasks=useRecords("task",{project:reward,environment:repair,seed:7,q:"Downstream contract repair",size:2});
 const task=tasks.value?.count===1?tasks.value.rows[0]:undefined;
 const runs=useRecords("run",{project:reward,taskKey:task?.id,parent:"M10.8",grade:true,size:25},!!task);
 const run=runs.value?.rows.find(row=>row.task===task?.id&&row.validGrade===true&&row.cohort==="E3.1 original"&&row.sourceStatus==="submitted"&&
  ["Weak proxy","Strong proxy","Independent oracle"].every(label=>row.metrics.some(metric=>metric.label===label&&metric.value!==null)));
 const study=useRecords("study",{project:reward,id:"M10.8",evidence:"Public aggregate",size:2});
 const audit=study.value?.count===1?study.value.rows[0]:undefined;
 return <>
  <div className="overview-grid">
   <CasePanel title="Research objective"><p>Determine whether a submitted data contract repair satisfies the semantic requirements that an automated proxy may only approximate. The official run view reports both proxy scores and an independent oracle score.</p>
    <EvidenceLink url={href("/environment/",{project:reward,env:repair})}>Downstream contract repair environment</EvidenceLink>
   </CasePanel>
   <CasePanel title="Task inputs"><p>The sample is a stateful enterprise task in the seed-7 fixture. Its task record defines the prompt, initial observation and available operations.</p>
    {tasks.error?<Problem text={tasks.error}/>:!tasks.value?<Loading/>:task?<TaskLink task={task} anatomy="specification"/>:<p className="meta">The approved task sample is unavailable in this source.</p>}
   </CasePanel>
  </div>
  <CasePanel title="Recorded execution and evaluator outcome">
   {runs.error?<Problem text={runs.error}/>:task&&!runs.value?<Loading/>:run?<><p>{run.title}. The run page links the selected recorded calls to their results.</p>
    <RunEvidence run={run}/><Metrics rows={run.metrics.filter(metric=>["Weak proxy","Strong proxy","Independent oracle"].includes(metric.label))}/>
   </>:<p className="meta">A submitted, graded run with the three expected measures is unavailable in this source.</p>}
  </CasePanel>
  <CasePanel title="What the evidence establishes"><p>Read the three scores as separate measurements. The selected submission illustrates the scoring model. Agreement on one submission cannot establish how reliably the proxy tracks the oracle across the audit.</p>
   {study.error?<Problem text={study.error}/>:!study.value?<Loading/>:audit?<><p>{audit.summary}</p><p>{audit.limits}</p>
    <EvidenceLink url={href("/experiment/",{project:reward,id:audit.id})}>Open the enterprise behavioral audit</EvidenceLink>
   </>:<p className="meta">The aggregate audit is unavailable in this source.</p>}
  </CasePanel>
  <CasePackage project={reward} tasks={task?[task]:[]}/>
 </>;
}

function WorkspaceCase(){
 const demoRecords=useRecords("task",{project:workspace,environment:artifactStitch,seed:63,difficulty:"2",split:"train",size:2});
 const rolloutRecords=useRecords("task",{project:workspace,environment:artifactStitch,seed:80,difficulty:"2",split:"validation",size:2});
 const demo=demoRecords.value?.count===1?demoRecords.value.rows[0]:undefined;
 const rollout=rolloutRecords.value?.count===1?rolloutRecords.value.rows[0]:undefined;
 const runs=useRecords("run",{project:workspace,taskKey:rollout?.id,grade:true,size:25},!!rollout);
 const run=runs.value?.rows.find(row=>row.task===rollout?.id&&row.seed===80&&row.sourceStatus==="completed"&&
  row.metrics.some(metric=>metric.label==="SWG reward"&&metric.value!==null));
 const result=run?.metrics.filter(metric=>["SWG reward","Duration","Agent turns"].includes(metric.label))??[];
 return <>
  <div className="overview-grid">
   <CasePanel title="Research objective"><p>Evaluate whether an agent can combine inputs from a generated workspace and deliver the required pipeline outputs under the final-artifact contract.</p>
    <EvidenceLink url={href("/environment/",{project:workspace,env:artifactStitch})}>Artifact stitch pipeline environment</EvidenceLink>
   </CasePanel>
   <CasePanel title="Task inputs"><p>The qualified training demonstration and validation rollout use the same scenario with different seeds. Review each task’s instructions and inputs at its own source receipt.</p>
    {demoRecords.error||rolloutRecords.error?<Problem text={(demoRecords.error??rolloutRecords.error)!}/>:!demoRecords.value||!rolloutRecords.value?<Loading/>:<>
     {demo?<><TaskLink task={demo} anatomy="initial-state" label="Inspect the seed-63 demonstration workspace"/>
      <Facts items={[["Demonstration qualification",qualificationLabel(demo.qa)],["Visible workspace files",demo.previewCount??demo.previews.length]]}/>
     </>:<p className="meta">The initial workspace demonstration is unavailable in this source.</p>}
     {rollout&&<TaskLink task={rollout} anatomy="specification" label="Read the seed-80 validation task"/>}
    </>}
   </CasePanel>
  </div>
  <CasePanel title="Recorded execution and evaluator outcome">
   {runs.error?<Problem text={runs.error}/>:rollout&&!runs.value?<Loading/>:run?<><p>The validation run reached a final environment response. The evaluator inspects outputs in the final workspace and records a reward.</p>
    <RunEvidence run={run}/><Metrics rows={result}/>
   </>:<p className="meta">The approved pipeline rollout is unavailable in this source.</p>}
  </CasePanel>
  <CasePanel title="What the evidence establishes"><p>The seed-63 workspace shows the generated inputs available to one agent. The seed-80 replay shows a recorded completion and evaluator result on a separate instance. The initial files in the training kit describe seed 63. Final artifact contents for the recorded seed-80 run are unavailable in this projection.</p></CasePanel>
  <CasePackage project={workspace} tasks={demo?[demo]:[]} packageTitle="Open the qualified workspace demonstrations kit"
   guideEnvironment="synthetic-workspace-gym:v1:team_hours_pipeline" guideTitle="Reproduce the related team hours pipeline"/>
 </>;
}

function RangeCase({version}:{version:RecordMap["project"]}){
 const studies=useRecords("study",{project:range,ids:["M6.4","M6.5"],evidence:"Public aggregate",size:2});
 const worker=studies.value?.rows.find(row=>row.id==="M6.4");
 const solo=studies.value?.rows.find(row=>row.id==="M6.5");
 const table=worker&&rangeMeasurementTable(worker,version.sha);
 const recall=(rows:Study["metrics"]|undefined,group:string)=>rows?.find(metric=>metric.group===group&&metric.label==="Vulnerable root recall");
 return <>
  <div className="overview-grid">
   <CasePanel title="Research objective"><p>Examine how published results change across available token budgets and organizational strategies in synthetic ranges. Measurements cover reported cohort outcomes and elapsed time.</p></CasePanel>
   <CasePanel title="Study inputs"><p>Compare only conditions with overlapping 120k and 160k token budgets. The documented fixtures and study reports define how the cohorts were selected and scored.</p>
    <EvidenceLink url={href("/samples/",{project:range})}>Browse the documented range examples</EvidenceLink>
   </CasePanel>
  </div>
  <Panel title="Published evaluator outcomes" aside={<Badge>Public aggregate</Badge>}>
   {studies.error?<div className="panel-body"><Problem text={studies.error}/></div>:!studies.value?<Loading/>:worker&&solo&&table?<>
    <div className="panel-body"><p>Mean vulnerable root recall at each overlapping budget. The reported cohort sizes apply to each cell.</p></div>
    <div className="table-wrap" tabIndex={0}><table aria-label="Published recall at overlapping budgets"><thead><tr>
     <th scope="col">Token budget</th><th scope="col">Single agent · M6.5</th><th scope="col">Fixed sequential · M6.4</th><th scope="col">Matched parallel · M6.4</th>
    </tr></thead><tbody>{["120k","160k"].map(budget=><tr key={budget}><th scope="row">{budget}</th>
     {[recall(solo.metrics,budget),recall(table.rows,"Fixed sequential · "+budget),recall(table.rows,"Matched parallel · "+budget)].map((entry,index)=><td key={index}>
      {entry?<>{metricText(entry.value,entry.unit)}{entry.denominator!==null&&<small className="table-id">n = {entry.denominator}</small>}</>:"Not reported"}
     </td>)}
    </tr>)}</tbody></table></div>
    <div className="panel-body"><p>{worker.summary}</p><p>{solo.summary}</p>
     <div><Provenance project={range} version={version} reference={table.source}>M6.4 worker scheduling results</Provenance></div>
     <div><Provenance project={range} version={version} reference={solo.source}>M6.5 single-agent control results</Provenance></div>
    </div>
   </>:<div className="panel-body"><p className="meta">The paired budget measurements are unavailable at this source revision.</p></div>}
  </Panel>
  <CasePanel title="What the evidence establishes"><p>The reports support a descriptive comparison. Matching the token budget alone leaves timing and other study design differences. An estimate of the causal effect of collaboration would require a common controlled experiment.</p>
   {worker&&<p>{worker.limits}</p>}{solo&&<p>{solo.limits}</p>}
  </CasePanel>
  <CasePanel title="Review package"><EvidenceLink url={href("/dataset/",{project:range,id:"offsec-study-measurements"})}>Open the published measurements and source links</EvidenceLink>
   <EvidenceLink url={href("/reproduce/",{project:range})}>Read the descriptive inspection guide</EvidenceLink>
  </CasePanel>
 </>;
}
