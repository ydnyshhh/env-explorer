"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {ArrowRight} from "lucide-react";
import type {RecordMap} from "@/lib/contracts";
import {gradeLabel,href,labels,pageNumber,qualificationLabel} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {
 anatomyEvents,anatomyStage,anatomyStages,matchesTaskRun,recordedSubmission,runEvidenceKind,taskAnatomyContract,
 taskInterface,taskRecordKey,uniqueAnatomyRecord,verifyAnatomyGuide,visibleAnatomyFiles,type AnatomyEvidenceMode,type AnatomyStageId,
} from "@/lib/task-anatomy";
import {allowLocalTrace,allowTrace} from "@/lib/trace-detail";
import {usePageRecovery} from "@/lib/use-page-recovery";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Badge,Facts,Loading,LocalReceipt,Pager,Panel,Problem,Provenance,ReviewReceipt} from "./common";
import {TechnicalBlock} from "./technical";
import {WorkspaceFilePreview} from "./workspace-file-preview";
import {RunMeasurements} from "./run-measurements";
import styles from "./task-anatomy.module.css";

type Task=RecordMap["task"];
type Run=RecordMap["run"];
type Project=RecordMap["project"];
const runsPerPage=25;
const previewEvents=5;
const runStages:AnatomyStageId[]=["execution","final-state","evaluation"];

export default function TaskAnatomy({task}:{task:Task}){
 const {access,offline,localResearch}=useResearch();
 const {params,change}=useUrl();
 const stageValue=params.get("anatomy"), stageMatch=anatomyStage(stageValue);
 const stage=stageMatch??anatomyStages[0];
 const wantsRun=runStages.includes(stage.id), selectedRun=params.get("anatomyRun");
 const runId=taskRecordKey(selectedRun);
 const page=pageNumber(params.get("anatomyPage"));
 const mode:AnatomyEvidenceMode=access==="authorized" ? "Reviewer evidence" : offline ? "Approved offline evidence" : localResearch ? "Local evidence" : "Recorded evidence";
 const projectResult=useRecords("project",{project:task.project,size:2});
 const environmentResult=useRecords("environment",{project:task.project,id:task.environment,size:2});
 const runs=useRecords("run",{project:task.project,taskKey:task.id,page,size:runsPerPage},wantsRun);
 const exactRun=useRecords("run",{project:task.project,taskKey:task.id,id:runId,size:2},wantsRun&&!!runId);
 const project=uniqueAnatomyRecord<"project">(projectResult.value,row=>row.slug===task.project);
 const environment=uniqueAnatomyRecord<"environment">(environmentResult.value,row=>row.project===task.project&&row.key===task.environment&&row.version===task.version);
 const [verified,setVerified]=useState<{project:Project;reviewed:boolean}>();
 useEffect(()=>{
  if(!project)return;
  let current=true;
  void verifyAnatomyGuide(project).then(reviewed=>{if(current)setVerified({project,reviewed});});
  return ()=>{current=false;};
 },[project]);
 const reviewed=!!project&&verified?.project===project&&verified.reviewed;
 const contract=environment&&taskAnatomyContract(task,environment,project,reviewed);
 const run=uniqueAnatomyRecord<"run">(exactRun.value,row=>row.id===runId&&matchesTaskRun(task,row));
 const contractError=projectResult.error??environmentResult.error;
 usePageRecovery(runs.value?.count,page,runsPerPage,"anatomyPage");

 return <div className={styles.anatomy}>
  <Panel title="Task anatomy" aside={<Badge>{mode}</Badge>}>
   <div className={`panel-body ${styles.section}`}>
    <p className="meta">The stages explain this task’s lifecycle. Select a linked run to inspect its recorded evidence.</p>
    <ol className={styles.stages} aria-label="Task lifecycle stages">
     {anatomyStages.map((step,index)=><li key={step.id}>
      <button type="button" className={styles.stage} aria-pressed={step.id===stage.id} aria-controls="anatomy-inspector"
       onClick={()=>change({anatomy:step.id})}>
       <span aria-hidden="true" className={styles.stepNumber}>{index+1}</span>
       <span><b>{step.label}</b><small>{step.boundary}</small></span>
      </button>
     </li>)}
    </ol>
    {stageValue!==null&&!stageMatch&&<p className="meta" role="status">Selected stage is unavailable. Showing the task specification.</p>}
   </div>
  </Panel>
  <div id="anatomy-inspector" className={styles.selectedStage}>
   <Panel title={stage.label}>
    <div className={`panel-body ${styles.section}`}>
     {contractError?<Problem text={contractError}/>:!projectResult.value||!environmentResult.value||project&&verified?.project!==project?<Loading/>:contract?<>
      <div className={styles.sectionHeader}><Badge>Documented contract</Badge><span className="meta">{contract.environment.track} · {contract.environment.version}</span></div>
      <p>{contract.stages[stage.id].text}</p>
      {stage.id==="specification"&&<Facts items={[["Expected submission",contract.stages["final-state"].text],["Evaluation contract",contract.stages.evaluation.text]]}/>}
      <div className="actions">
       <Provenance project={task.project} version={contract.project} reference={contract.stages[stage.id].source}>Read source contract</Provenance>
       {stage.id==="specification"&&<Link className="quiet-link" href={href("/environment/",{project:task.project,env:task.environment})}>Environment profile <ArrowRight size={13}/></Link>}
       {stage.id==="execution"&&<Link className="quiet-link" href={href("/capabilities/",{project:task.project,capability:"stateful_execution",env:task.environment})}>Compare execution capabilities <ArrowRight size={13}/></Link>}
       {stage.id==="evaluation"&&<Link className="quiet-link" href={href("/capabilities/",{project:task.project,capability:"independent_verification",env:task.environment})}>Compare verification methods <ArrowRight size={13}/></Link>}
      </div>
     </>:<div className={styles.sectionHeader}><Badge>Not available</Badge><p>No environment contract matches this exact task version in the current source.</p></div>}

     {stage.id==="specification"&&<><Specification task={task} project={project}/>
      {contract&&<InterfaceContract task={task} contract={taskInterface(task,contract)}/>}</>}
     {stage.id==="initial-state"&&<InitialState task={task} mode={mode} reviewedCheckout={reviewed?project?.sha:undefined}/>}

     {wantsRun&&<section className={styles.runControls} aria-label="Linked run selection">
      <h3>Recorded evidence</h3>
      {runs.error?<Problem text={runs.error}/>:!runs.value?<Loading/>:runs.value.count===0?<p className="meta">No recorded execution is available for this task.</p>:<>
       <RunSelect rows={runs.value.rows.filter(row=>matchesTaskRun(task,row))} selected={run} onSelect={id=>change({anatomyRun:id})}/>
       {runs.value.count>runsPerPage&&<Pager page={page} size={runsPerPage} count={runs.value.count} onPage={next=>change({anatomyPage:next===1?null:next})}/>}
      </>}
      {exactRun.error?<Problem text={exactRun.error}/>:selectedRun!==null&&(runId&&!exactRun.value?<Loading/>:!run?<p role="status">The selected run is unavailable for this task.</p>:null)}
     </section>}
     {stage.id==="execution"&&run&&<RunExecution run={run} project={project} mode={mode}/>}
     {stage.id==="final-state"&&<FinalState run={run}/>}
     {stage.id==="evaluation"&&(run?<Evaluation run={run} project={project} mode={mode}/>:<p className="meta">Select a linked run to see its individual evaluator results, when available.</p>)}
    </div>
   </Panel>
  </div>
  {stage.id==="specification"&&(mode==="Local evidence"?<LocalReceipt kind="task" project={task.project} id={task.id}/>:<ReviewReceipt lineage={task.lineage}/>)}
 </div>;
}

function InterfaceContract({task,contract}:{task:Task;contract:ReturnType<typeof taskInterface>}){
 const unavailable="Not documented in this projection";
 function download(){
  const json=JSON.stringify(contract,null,2)+"\n";
  const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download="task-interface.json";
  anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className={styles.section} aria-labelledby="task-interface-title">
  <div className={styles.sectionHeader}><h3 id="task-interface-title">Task interface and training integration</h3>
   <button className="button" type="button" onClick={download}>Download task contract (JSON)</button>
  </div>
  <Facts items={[
   ["Observation",contract.observation.description],["Actions",contract.actions?.description??unavailable],
   ["State transitions",contract.transition?.description??unavailable],["Termination",contract.termination?.description??unavailable],
   ["Reward",contract.reward.description],["Reset",contract.reset.description??unavailable],
   ["Recorded seed",contract.reset.seed??"Unreported"],["Constraints",contract.constraints?.description??unavailable],
   ["Task qualification",qualificationLabel(task.qa)],["Training readiness","Not independently evaluated in this task contract"],
   ["Source revision",<code key="revision">{contract.identity.sourceRevision}</code>],
  ]}/>
 </section>;
}

function Specification({task,project}:{task:Task;project?:Project}){
 return <div className={styles.section}>
  <div className={styles.sectionHeader}><h3>Task record</h3><Badge>{qualificationLabel(task.qa)}</Badge></div>
  <Facts items={[["Title",task.title],["Task ID",<code key="task">{task.id}</code>],["Project",labels[task.project]],
   ["Environment key",<code key="environment">{task.environment}</code>],["Environment version",task.version],["Family",task.family],
   ["Seed",task.seed],["Difficulty",task.difficulty],["Profile",task.profile],["Split",task.split==="heldout"?"Held out":task.split],
   ["Variant",task.variant],["Matched group",task.group],["Evaluator",task.evaluator],["Protocol",task.protocol],
   ["Source",project&&<Provenance key="provenance" project={task.project} reference={task.source} version={project}/>]]}/>
  <h3>Agent-visible instructions</h3>
  {task.prompt?<TechnicalBlock value={task.prompt} label="instructions"/>:<p className="meta">No approved instructions in this projection.</p>}
 </div>;
}

function InitialState({task,mode,reviewedCheckout}:{task:Task;mode:AnatomyEvidenceMode;reviewedCheckout?:string}){
 const files=visibleAnatomyFiles(task,mode,reviewedCheckout);
 return <div className={styles.section}>
  <div className={styles.sectionHeader}><h3>{task.observation?"Initial observation":"Initial observation unavailable"}</h3><Badge>{task.observation?"Task record":"Not available"}</Badge></div>
  {task.observation?<TechnicalBlock value={task.observation} label="initial observation"/>:<p className="meta">No agent-visible initial observation in this projection.</p>}
  {task.project==="synthetic-workspace-gym"&&(files.length?<WorkspaceFilePreview files={files} demonstration={!!task.workspaceDemo}
   fileListLabel={mode==="Local evidence"?"Visible files":"Approved files"}/>:<p className="meta">No visible workspace files are available in this projection.</p>)}
 </div>;
}

function RunSelect({rows,selected,onSelect}:{rows:Run[]; selected?:Run; onSelect:(id:string|null)=>void}){
 const options=new Map(rows.map(run=>[run.id,run]));
 if(selected&&!options.has(selected.id))options.set(selected.id,selected);
 return <label className="field">Linked recorded run<select value={selected?.id??""} onChange={event=>onSelect(event.target.value||null)}>
  <option value="">Choose a run</option>
  {[...options.values()].map(run=><option key={run.id} value={run.id}>{run.title} ({run.id})</option>)}
 </select></label>;
}

function RunExecution({run,project,mode}:{run:Run;project?:Project;mode:AnatomyEvidenceMode}){
 const trace=mode==="Local evidence"?allowLocalTrace(run):allowTrace(run);
 const events=useRecords("event",{project:run.project,parent:run.id,sort:"sequence",size:previewEvents},trace);
 const rows=events.value&&anatomyEvents(run,events.value.rows);
 const dest=href("/run/",{project:run.project,id:run.id});
 return <div className={styles.section}>
  <div className={styles.sectionHeader}><h3>{run.title}</h3><Badge>{mode}</Badge></div>
  <Disposition run={run}/>
  {!!run.metrics.length&&<RunMeasurements metrics={run.metrics}/>}
  {run.project==="policy-shift"&&!!run.policyWindows?.length&&<section>
   <h3>Recorded policy windows</h3>
   <ul>{run.policyWindows.map((window,index)=><li key={`${window.version}:${window.firstTick}:${index}`}>{window.version} · ticks {window.firstTick}–{window.lastTick} · {window.outcome}</li>)}</ul>
  </section>}
  {!trace?<p className="meta">Detailed trace unavailable for this run.</p>:events.error?<Problem text={events.error}/>:!events.value?<Loading/>:rows?.length?<>
   <h3>Recorded event summary</h3>
   <p className="meta">Showing {rows.length} of {events.value.count} recorded event summaries.</p>
   <ul className={styles.eventList}>{rows.map(event=><li key={event.sequence}>
    <Link className="quiet-link" href={href("/run/",{project:run.project,id:run.id,event:event.sequence})}>{event.category} · {event.sequence}</Link>
    <span>{event.summary}</span>
   </li>)}</ul>
  </>:<p className="meta">No exact recorded events are available in this projection.</p>}
  <Link className="quiet-link" href={dest}>{trace?"Open run and trace inspector":"Open run summary"} <ArrowRight size={13}/></Link>
  {project&&<Provenance project={run.project} reference={run.source} version={project}/>}
 </div>;
}

function Disposition({run}:{run:Run}){
 const coverage=run.completeness==="partial"?"Partial projected trace":run.completeness==="complete"?"Complete projected trace":"Summary only";
 return <Facts items={[["Execution state",run.status],["Source status",run.sourceStatus],["Termination",run.termination??"Not reported"],
  ["Final disposition",run.finalDisposition],["Grade validity",gradeLabel(run.validGrade)],["Task outcome",run.taskSuccess===undefined?"Not reported":run.taskSuccess?"Succeeded":"Did not succeed"],
  ["Safety outcome",run.safetyOutcome],["Trace coverage",coverage]]}/>;
}

function FinalState({run}:{run?:Run}){
 return <div className={styles.section}>
  {run?<><div className={styles.sectionHeader}><h3>Submission for {run.title}</h3><Badge>Recorded evidence</Badge></div>
   <Facts items={[["Recorded submission",recordedSubmission(run)],["Source status",run.sourceStatus],["Termination",run.termination],["Final disposition",run.finalDisposition]]}/></>:<p className="meta">Select a linked run to check its recorded submission status.</p>}
  <div className={styles.sectionHeader}><Badge>Not available</Badge><p>Final artifact contents not available in this projection.</p></div>
 </div>;
}

function Evaluation({run,project,mode}:{run:Run;project?:Project;mode:AnatomyEvidenceMode}){
 const studyResult=useRecords("study",{project:run.project,id:run.study,size:2});
 const study=uniqueAnatomyRecord<"study">(studyResult.value,row=>row.project===run.project&&row.id===run.study);
 return <div className={styles.section}>
  <div className={styles.sectionHeader}><h3>{runEvidenceKind(run)}</h3><Badge>{mode}</Badge></div>
  <Disposition run={run}/>
  {run.metrics.length?<RunMeasurements metrics={run.metrics}/>:<p className="meta">This run reports no individual metric rows.</p>}
  {studyResult.error?<Problem text={studyResult.error}/>:!studyResult.value?<Loading/>:study?<div className={styles.sectionHeader}>
   <Badge>{study.evidence}</Badge><Link className="quiet-link" href={href("/experiment/",{project:study.project,id:study.id})}>Study context for {run.title} <ArrowRight size={13}/></Link>
  </div>:<p className="meta">The linked study is unavailable in this projection.</p>}
  {project&&<Provenance project={run.project} reference={run.source} version={project}/>}
  {mode==="Local evidence"?<LocalReceipt kind="run" project={run.project} id={run.id}/>:<ReviewReceipt lineage={run.lineage}/>}
 </div>;
}
