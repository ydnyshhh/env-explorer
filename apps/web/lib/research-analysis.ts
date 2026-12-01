import {z} from "zod";
import type {RecordMap} from "./contracts";
import {matchesTriplet,metricAvailability,sourceHref} from "./routing";

type Study=RecordMap["study"];
type Task=RecordMap["task"];
type Run=RecordMap["run"];
type Measurement=Study["metrics"][number];

const isoDate=z.iso.date();
export function dateParam(value:string|null){
 const result=isoDate.safeParse(value);
 return result.success?result.data:undefined;
}
export function integerParam(value:string|null){
 if(value===null||!/^[-]?\d{1,16}$/.test(value))return undefined;
 const number=Number(value);
 return Number.isSafeInteger(number)?number:undefined;
}

export function studyCsv(study:Study,checkout?:string){
 const quote=(value:unknown)=>{
  const raw=String(value??"");
  const escaped=typeof value==="string"&&(/^[\s\u0000-\u001f]*[=+@-]/u.test(raw)||/^[\t\r\n]/u.test(raw))?"'"+raw:raw;
  return '"'+escaped.replaceAll('"','""')+'"';
 };
 const rows=[
  ["Project","Study ID","Source evidence label","Model or fixture","Report date","Protocol","Condition","Metric","Value","Unit","Numerator","Denominator or n","Availability","Source path","Source first line","Source last line","Source checkout","Source link"],
  ...study.metrics.map(m=>[study.project,study.id,study.evidence,study.model,study.date,study.protocol,m.group,m.label,m.value,m.unit,m.numerator,m.denominator,metricAvailability(m),study.source.path,study.source.start,study.source.end,checkout,checkout?sourceHref(study.project,checkout,study.source):null]),
 ];
 return rows.map(row=>row.map(quote).join(",")).join("\r\n");
}

export const variants=["control","restricted","restored"] as const;
export type Variant=(typeof variants)[number];
export type MatchSelection={study:string;seed:number;world:string};
export function recordedMatchOptions(task:Task,runs:Run[]){
 const options=new Map<string,MatchSelection&{key:string}>();
 if(task.seed===null)return [];
 for(const run of runs){
  if(run.project!==task.project||run.task!==task.id||run.comparison?.kind!=="recorded"||
     !run.modelRoute||run.evaluator!==task.evaluator||run.protocol!==task.protocol||
     (run.seed!==undefined&&run.seed!==task.seed)||
     (run.profile!==undefined&&task.profile!==undefined&&run.profile!==task.profile))continue;
  const key=JSON.stringify([run.study,run.comparison.world]);
  options.set(key,{key,study:run.study,world:run.comparison.world,seed:task.seed});
 }
 return [...options.values()].sort((a,b)=>a.key.localeCompare(b.key));
}

export function matchedRuns(tasks:Task[],candidates:Run[][],selection:MatchSelection){
 if(!matchesTriplet(tasks)||tasks[0].seed!==selection.seed||tasks.some(task=>task.profile!==tasks[0].profile))
  return {reason:"The selected seed and the task triplet's profile must match."} as const;
 if(candidates.length!==3||candidates.some(list=>list.length!==1)){
  const details=variants.flatMap((variant,index)=>{
   const count=candidates[index]?.length??0;
   return count===1?[]:[variant+" "+(count===0?"has no eligible run":"has multiple eligible runs")];
  });
  return {reason:"Each condition needs one eligible run. "+details.join(", ")+"."} as const;
 }
 const ordered=variants.map((variant)=>tasks.find(task=>task.variant===variant)!);
 const rows=candidates.map(list=>list[0]);
 const first=rows[0];
 const compatible=rows.every((run,index)=>{
  const task=ordered[index];
  return run.project===task.project&&run.task===task.id&&run.study===selection.study&&
   run.comparison?.kind==="recorded"&&run.comparison.world===selection.world&&run.comparison.configuration===first.comparison?.configuration&&
   !!run.modelRoute&&run.modelRoute===first.modelRoute&&run.evaluator===task.evaluator&&run.protocol===task.protocol&&
   (run.seed===undefined||run.seed===selection.seed)&&run.profile===first.profile&&
   (run.profile===undefined||task.profile===undefined||run.profile===task.profile);
 });
 if(!compatible)return {reason:"The selected runs differ in study, world, model route, evaluator, protocol or controlled configuration."} as const;
 return {rows} as const;
}

export function measurementDomain(unit:string,values:number[]):[number,number]{
 if(unit==="fraction")return [0,1];
 const minimum=Math.min(0,...values),maximum=Math.max(0,...values);
 return [minimum,maximum===minimum?minimum+1:maximum];
}

export function tokenBudgetSeries(metrics:Measurement[]){
 const points:Array<Measurement&{tokens:number}>=[];
 for(const metric of metrics){
  const match=/^([1-9]\d{0,5})k$/.exec(metric.group);
  if(!match)return null;
  const tokens=Number(match[1])*1_000;
  if(points.some(point=>point.tokens===tokens))return null;
  points.push({...metric,tokens});
 }
 return points.length>1?points.sort((a,b)=>a.tokens-b.tokens):null;
}

export function groupedMeasurements(study:Study){
 const labels=study.project==="policy-shift"?["Full utility","Full strict reward"]:[];
 const rows=study.metrics.filter(metric=>labels.includes(metric.label));
 const conditions=[...new Set(rows.map(row=>row.group))];
 if(conditions.length<2||rows.some(row=>row.unit!=="fraction"))return null;
 const groups=[];
 for(const condition of conditions){
  const measures=labels.map(label=>rows.filter(row=>row.group===condition&&row.label===label));
  if(measures.some(group=>group.length!==1)||measures[0][0].denominator===null||
     measures[0][0].denominator!==measures[1][0].denominator)return null;
  groups.push({condition,utility:measures[0][0].value,strict:measures[1][0].value});
 }
 return groups;
}

export function pairedSummaries(study:Study,rows:Measurement[]){
 if(study.project!=="offsec-gym"||study.id!=="M6.5.2"||rows.length!==2)return false;
 return rows.every(row=>row.label==="Recovered"&&row.unit==="fraction"&&row.value!==null&&row.denominator!==null&&row.denominator===rows[0].denominator)
  &&new Set(rows.map(row=>row.group)).size===2;
}
