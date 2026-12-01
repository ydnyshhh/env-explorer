"use client";
import Link from "next/link";
import type {RecordMap} from "@/lib/contracts";
import {integerParam,matchedRuns,recordedMatchOptions,variants} from "@/lib/research-analysis";
import {gradeLabel,href,metricAvailability,metricText,pageNumber} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useFilterScope,usePageRecovery} from "@/lib/use-page-recovery";
import {useUrl} from "@/lib/use-url";
import {Empty,Facts,Loading,Pager,Panel,Problem,ReviewReceipt} from "./common";

const MATCH_PARAMS=["matchedStudy","matchedSeed","world","matchPage"] as const;

export function RecordedComparison({tasks}:{tasks:RecordMap["task"][]}){
 const {access}=useResearch();
 const {params,change}=useUrl();
 const study=params.get("matchedStudy")??"",world=params.get("world")??"";
 const ordered=variants.map(variant=>tasks.find(task=>task.variant===variant));
 const anchor=ordered[0];
 const seed=integerParam(params.get("matchedSeed"))??anchor?.seed??undefined;
 const page=pageNumber(params.get("matchPage")??null),size=25;
 const eligible=access==="authorized";
 const enabled=eligible&&!!study&&!!world&&seed!==undefined;
 const discovered=useRecords("run",{project:"policy-shift",taskKey:anchor?.id,comparisonKind:"recorded",page,size},
  eligible&&!!anchor&&anchor.seed!==null);
 useFilterScope(MATCH_PARAMS);
 usePageRecovery(discovered.value?.count,page,size,"matchPage");
 const choices=anchor&&discovered.value?recordedMatchOptions(anchor,discovered.value.rows):[];
 const currentKey=JSON.stringify([study,world]);
 const inChoices=choices.some(choice=>choice.key===currentKey);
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
 {discovered.error?<Problem text={discovered.error}/>:!discovered.value&&anchor?.seed!=null?<Loading/>:choices.length?
 <form className="filters" key={JSON.stringify([currentKey,page,anchor?.id])} onSubmit={event=>{
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const choice=choices.find(item=>item.key===form.get("cohort"));
  if(choice)change({matchedStudy:choice.study,world:choice.world,matchedSeed:choice.seed});
 }}>
  <label>Recorded study and world<select name="cohort" required defaultValue={inChoices?currentKey:""}>
   <option value="">Choose available evidence</option>
   {choices.map(choice=><option value={choice.key} key={choice.key}>{choice.study} · {choice.world}</option>)}
  </select></label>
  <p className="meta">Task seed {anchor?.seed}</p>
  <button className="button" type="submit">Compare recorded runs</button>
 </form>:!enabled?<Empty title="No recorded choices on this page" text="The current collection has no eligible control run here for the selected task triplet."/>:null}
 {discovered.value&&discovered.value.count>size&&<Pager page={page} size={size} count={discovered.value.count} onPage={matchPage=>change({matchPage})}/>}
 {error?<Problem text={error}/>:!enabled?null:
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
