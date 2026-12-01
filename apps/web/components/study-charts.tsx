"use client";
import {useState} from "react";
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer,Scatter,ScatterChart,Tooltip,XAxis,YAxis} from "recharts";
import type {RecordMap} from "@/lib/contracts";
import {groupedMeasurements,measurementDomain,pairedSummaries,tokenBudgetSeries} from "@/lib/research-analysis";
import {metricText} from "@/lib/routing";
import {Panel,Provenance} from "./common";

const margin={top:8,left:8,right:16,bottom:14};
const tick={fontSize:11,fill:"var(--muted)"};
const tooltip={background:"var(--surface)",border:"1px solid var(--border-strong)",borderRadius:6,color:"var(--foreground)"};

export default function Charts({study}:{study:RecordMap["study"]}){
 const metrics=study.metrics;
 const keyFor=(m:RecordMap["study"]["metrics"][number])=>m.label+" · "+m.unit;
 const metricKeys=[...new Set(metrics.filter(m=>m.value!==null).map(keyFor))].filter(key=>
  new Set(metrics.filter(m=>keyFor(m)===key&&m.value!==null).map(m=>m.group)).size>=2);
 const group="Full utility and strict reward";
 const grouped=groupedMeasurements(study);
 const choices=grouped?[group,...metricKeys]:metricKeys;
 const [choice,setChoice]=useState("");
 const selected=choices.includes(choice)?choice:choices[0];
 if(!selected)return null;
 const data=metrics.filter(m=>keyFor(m)===selected);
 const unit=selected===group?"fraction":data[0].unit;
 const ticks={tick,stroke:"var(--border-strong)"};
 const axis={...ticks,tickFormatter:(value:number)=>metricText(value,unit),domain:measurementDomain(unit,data.flatMap(m=>m.value===null?[]:[m.value]))};
 const budget=tokenBudgetSeries(data);
 const paired=pairedSummaries(study,data);
 const tip={contentStyle:tooltip,itemStyle:{color:"var(--foreground)"},formatter:(value:unknown)=>metricText(typeof value==="number"?value:null,unit)};
 const chart=grouped&&selected===group?
  <BarChart accessibilityLayer={false} data={grouped} margin={margin}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="condition" {...ticks}/><YAxis {...axis}/><Tooltip {...tip}/><Legend/>
  <Bar dataKey="utility" name="Full utility" fill="var(--chart)" isAnimationActive={false}/><Bar dataKey="strict" name="Full strict reward" fill="var(--foreground)" isAnimationActive={false}/></BarChart>
  :budget?
  <LineChart accessibilityLayer={false} data={budget} margin={margin}><CartesianGrid vertical={false} stroke="var(--border)"/>
  <XAxis dataKey="tokens" type="number" domain={["dataMin","dataMax"]} ticks={budget.map(row=>row.tokens)} tickFormatter={n=>n/1000+"k"} {...ticks}/><YAxis {...axis}/>
  <Tooltip {...tip} labelFormatter={n=>Number(n).toLocaleString()+" tokens"}/><Line dataKey="value" name={data[0].label} stroke="var(--chart)" strokeWidth={2} isAnimationActive={false}/></LineChart>
  :paired?
  <ScatterChart accessibilityLayer={false} margin={margin}><CartesianGrid vertical={false} stroke="var(--border)"/>
  <XAxis type="number" dataKey="condition" domain={[-0.25,1.25]} ticks={[0,1]} tickFormatter={n=>data[n]?.group??""} {...ticks}/>
  <YAxis type="number" dataKey="value" {...axis}/>
  <Tooltip contentStyle={tooltip} content={({active,payload})=>active&&payload?.[0]?<div className="panel-body" style={tooltip}>{payload[0].payload.group} · {metricText(payload[0].payload.value,unit)}</div>:null}/>
  <Scatter data={data.map((row,condition)=>({...row,condition}))} fill="var(--chart)" isAnimationActive={false}/></ScatterChart>
  :<BarChart accessibilityLayer={false} data={data} margin={margin}><CartesianGrid vertical={false} stroke="var(--border)"/>
  <XAxis dataKey="group" interval="preserveStartEnd" {...ticks}/><YAxis {...axis}/><Tooltip {...tip}/>
  <Bar dataKey="value" name={data[0].label} fill="var(--chart)" isAnimationActive={false} maxBarSize={64} radius={[3,3,0,0]}/></BarChart>;
 return <Panel title="Study chart" aside={choices.length>1?<label className="field">Metric<select value={selected} onChange={e=>setChoice(e.target.value)}>{choices.map(key=><option key={key}>{key}</option>)}</select></label>:undefined}>
 <p className="chart-note" style={{paddingTop:10}}>{selected===group?"Utility and strict reward share the reported denominator within each condition.":data[0].label+" · "+(unit==="fraction"?"percent":unit)+(budget?" by configured token budget":paired?" across paired cohort summaries":"")}</p>
 <div className="chart" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">{chart}</ResponsiveContainer></div>
 <p className="chart-note">See the table for exact values, eligibility and missing measurements. <Provenance project={study.project} reference={study.source}>Study source</Provenance></p></Panel>;
}
