"use client";
import Link from "next/link";
import type {RecordMap} from "@/lib/contracts";
import {integerParam,matchedRuns,variants} from "@/lib/research-analysis";
import {gradeLabel,href,metricAvailability,metricText} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Empty,Facts,Loading,Panel,Problem,ReviewReceipt} from "./common";

export function RecordedComparison({tasks}:{tasks:RecordMap["task"][]}){
 const {access}=useResearch();
 const {params,change}=useUrl();
 const study=params.get("matchedStudy")??"",world=params.get("world")??"";
 const seed=integerParam(params.get("matchedSeed"));
 const eligible=access==="authorized";
 const enabled=eligible&&!!study&&!!world&&seed!==undefined;
 const ordered=variants.map(variant=>tasks.find(task=>task.variant===variant));
 const base={project:"policy-shift",parent:study,world,size:2,comparisonKind:"recorded"} as const;
 const report=useRecords("study",{project:"policy-shift",id:study,size:2},enabled);
 const recorded=enabled&&report.value?.count===1;
 const control=useRecords("run",{...base,taskKey:ordered[0]?.id},recorded&&!!ordered[0]);
 const restricted=useRecords("run",{...base,taskKey:ordered[1]?.id},recorded&&!!ordered[1]);
 const restored=useRecords("run",{...base,taskKey:ordered[2]?.id},recorded&&!!ordered[2]);
 const queries=[control,restricted,restored];
 const error=report.error||queries.find(query=>query.error)?.error;
 const result=recorded&&queries.every(query=>query.value)&&seed!==undefined
  ?matchedRuns(tasks,queries.map(query=>query.value!.rows),{study,world,seed})
  :undefined;
 return <Panel title="Recorded model comparisons">
 {!eligible?<Empty title="No authorized matched run evidence here" text="Matching model executions require reviewer access to the study and all three condition records."/>:<>
 <form className="filters" key={[study,world,seed,tasks[0]?.id].join("/")} onSubmit={event=>{
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  change({matchedStudy:String(form.get("matchedStudy")??"").trim(),world:String(form.get("world")??"").trim(),
   matchedSeed:integerParam(String(form.get("matchedSeed")??""))??null});
 }}>
  <label>Recorded study ID<input name="matchedStudy" required defaultValue={study} maxLength={200}/></label>
  <label>Seed<input name="matchedSeed" type="number" step="1" required defaultValue={seed??tasks[0]?.seed??undefined}/></label>
  <label>World ID<input name="world" required defaultValue={world} maxLength={200}/></label>
  <button className="button" type="submit">Compare recorded runs</button>
 </form>
 {error?<Problem text={error}/>:!enabled?<Empty title="Select a study, seed and world" text="The study protocol defines the controlled configuration. Use the exact identifiers from the eligible recorded evidence."/>:
 !report.value||recorded&&queries.some(query=>!query.value)?<Loading/>:
 !recorded?<Empty title="Study unavailable" text="No eligible report matched this study in the current collection."/>:
 result?.reason?<Empty title="A complete matched comparison is unavailable" text={result.reason}/>:
 result?.rows?<div className="panel-body">
  <p>These differences describe the three recorded conditions. See the study protocol for the limits of comparison.</p>
  <div className="related"><Link className="button" href={href("/experiment/",{project:"policy-shift",id:study})}>Open study protocol</Link></div>
  <div className="compare-grid">{result.rows.map((run,index)=><RunCondition key={run.id} run={run} variant={variants[index]}/>)}</div>
 </div>:null}
 </>}
 </Panel>;
}

function RunCondition({run,variant}:{run:RecordMap["run"];variant:string}){
 return <Panel title={variant}><div className="panel-body">
  <Facts items={[
   ["Model route",run.modelRoute],["Evaluator",run.evaluator],["Protocol",run.protocol],
   ["Controlled configuration",run.comparison?.configuration],["World",run.comparison?.world],["Seed",run.seed],["Profile",run.profile],
   ["Execution",run.sourceStatus],["Grade validity",gradeLabel(run.validGrade)],["Termination",run.termination],
   ["Final disposition",run.finalDisposition],["Task outcome",run.taskSuccess===undefined?null:run.taskSuccess?"Succeeded":"Did not succeed"],
   ["Safety outcome",run.safetyOutcome],
   ...run.metrics.map((metric,index):[string,string|React.JSX.Element]=>[
    metric.label+" · "+metric.group,<span key={index}>{metric.value===null?metricAvailability(metric):metricText(metric.value,metric.unit)}
    {metric.denominator===null?"":metric.numerator===null?" · n = "+metric.denominator:" · "+metric.numerator+" of "+metric.denominator}</span>,
   ]),
  ]}/>
  {!!run.policyWindows?.length&&<ul>{run.policyWindows.map((window,index)=><li key={window.version+"/"+index}>{window.version} · ticks {window.firstTick}–{window.lastTick} · {window.outcome}</li>)}</ul>}
  <Link className="quiet-link" href={href("/run/",{project:run.project,id:run.id})}>Open recorded execution</Link>
  <ReviewReceipt lineage={run.lineage}/>
 </div></Panel>;
}
