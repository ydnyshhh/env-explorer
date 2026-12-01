import type {RecordMap} from "@/lib/contracts";
import {metricAvailability,metricText} from "@/lib/routing";

export function RunMeasurements({metrics}:{metrics:RecordMap["run"]["metrics"]}){
 return <div className="run-metrics" role="group" aria-label="Individual run metrics">{metrics.map((metric,index)=><div key={`${metric.group}:${metric.label}:${index}`}>
  <span>{metric.label}</span>
  <strong>{metric.value===null?metricAvailability(metric):metricText(metric.value,metric.unit)}</strong>
  <small>{[metric.group,metric.unit,metric.denominator===null?null:metric.numerator===null?`n = ${metric.denominator}`:`${metric.numerator} of ${metric.denominator}`].filter(Boolean).join(" · ")}</small>
 </div>)}</div>;
}
