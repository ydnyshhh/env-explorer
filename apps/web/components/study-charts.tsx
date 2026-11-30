"use client";
import {useState} from "react";
import {Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {RecordMap} from "@/lib/contracts";
import {metricText} from "@/lib/routing";
import {Panel,Provenance} from "./common";

export default function Charts({study}:{study:RecordMap["study"]}){
 const metrics=study.metrics;
 const keys=[...new Set(metrics.filter(m=>m.value!==null).map(m=>m.label+" · "+m.unit))];
 const [choice,setChoice]=useState("");
 const selected=keys.includes(choice)?choice:keys[0];
 if(!selected)return null;
 const data=metrics.filter(m=>m.label+" · "+m.unit===selected);
 const unit=data[0].unit;
 return <Panel title="Study chart" aside={<label className="field">Metric<select value={selected} onChange={e=>setChoice(e.target.value)}>{keys.map(key=><option key={key}>{key}</option>)}</select></label>}>
 <p className="chart-note" style={{paddingTop:10}}>{data[0].label} · {unit==="fraction"?"percent":unit}{data.every(m=>/^\d+k$/.test(m.group))?" by configured token budget":""}</p>
 <div className="chart" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{top:6,left:5,right:12,bottom:16}}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="group" tick={{fontSize:11,fill:"var(--muted)"}} interval="preserveStartEnd" stroke="var(--border-strong)"/><YAxis tick={{fontSize:11,fill:"var(--muted)"}} stroke="var(--border-strong)" tickFormatter={v=>metricText(Number(v),unit)} domain={unit==="fraction"||unit==="reward score"?[0,1]:[0,"auto"]}/><Tooltip contentStyle={{background:"var(--surface)",border:"1px solid var(--border-strong)",borderRadius:6,color:"var(--foreground)"}} itemStyle={{color:"var(--foreground)"}} cursor={{fill:"var(--surface-muted)"}} formatter={v=>metricText(typeof v==="number"?v:null,unit)}/><Bar dataKey="value" name={data[0].label} fill="var(--chart)" isAnimationActive={false} maxBarSize={64} radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div>
 <p className="chart-note">See the table for exact values, eligibility and missing measurements. <Provenance project={study.project} reference={study.source}>Study source</Provenance></p></Panel>;
}
