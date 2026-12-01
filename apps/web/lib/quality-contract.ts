import {z} from "zod";
import {metric,slugSchema,type RecordMap} from "./contracts";
import type {ResearchDataSource} from "./data";

export const qualityDimensions = {
 task_correctness:"Task correctness",reward_reliability:"Reward reliability",negative_controls:"Negative controls",
 task_diversity:"Task diversity",difficulty_calibration:"Difficulty calibration",reproducibility:"Reproducibility",
 isolation:"Isolation",failure_analysis:"Failure analysis",split_integrity:"Split integrity",
 training_suitability:"Training suitability",data_integrity:"Data integrity",
} as const;
export const qualityStatuses = {
 pass:"Passed",fail:"Failed",partial:"Partial scope",pending:"Unconfirmed",not_evaluated:"Not evaluated",
 not_applicable:"Not applicable",documented_only:"Documented only",
} as const;
export const qualityKinds = {
 documented_contract:"Public methodology",scripted_qa:"Scripted qualification",public_aggregate:"Public aggregate",
 approved_qa:"Approved QA",local_only:"Local evidence",
} as const;

export const QUALITY_REPORT_BYTES=128_000;
export const QUALITY_REPORT_PREFIX="review-qa-v1-";
export const qualitySlug=z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
export const qualityKey=z.string().min(1).max(200).regex(/^[A-Za-z0-9_:/.-]+$/);
const qualityText=z.string().min(1).max(800).refine(value=>value===value.trim());
const reportMetric=metric.refine(measurement=>[measurement.group,measurement.label,measurement.unit,measurement.missingReason]
 .every(value=>value===undefined||value===value.trim()));
const sha256=z.string().regex(/^[a-f0-9]{64}$/);
const checkout=z.string().regex(/^[a-f0-9]{40}$/);
export const qualityCheckFields={
 id:qualitySlug,dimension:z.enum(Object.keys(qualityDimensions) as (keyof typeof qualityDimensions)[]),
 title:qualityText,method:qualityText,status:z.enum(Object.keys(qualityStatuses) as (keyof typeof qualityStatuses)[]),
 protocol:qualityText.nullable(),population:qualityText.nullable(),metric:reportMetric.optional(),limitations:qualityText,
};

export const approvedQualityReport=z.strictObject({
 schemaVersion:z.literal("reviewer-qa/1.0"),reportId:qualitySlug,project:slugSchema.exclude(["offsec-gym"]),datasetId:qualityKey,
 sourceCheckout:checkout,snapshotId:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/),snapshotSha256:sha256,
 checks:z.array(z.strictObject({...qualityCheckFields,taskId:qualityKey.optional()})).min(1).max(40),
}).refine(report=>new Set(report.checks.map(check=>check.id)).size===report.checks.length&&
 new Set(report.checks.flatMap(check=>check.taskId?[check.taskId]:[])).size<=25);

export type QualityReport=z.infer<typeof approvedQualityReport>;
export type QualityCheck=QualityReport["checks"][number];

export function isQualityArtifactId(id:string){
 return id.startsWith(QUALITY_REPORT_PREFIX)&&qualitySlug.safeParse(id.slice(QUALITY_REPORT_PREFIX.length)).success;
}

export function matchesQualityAttachment(dataset:RecordMap["dataset"],artifact:RecordMap["artifact"]){
 const lineage=dataset.lineage;
 return dataset.project!=="offsec-gym"&&!!lineage&&!!dataset.artifactIds?.includes(artifact.id)&&
  isQualityArtifactId(artifact.id)&&artifact.format==="json"&&artifact.bytes<=QUALITY_REPORT_BYTES&&
  artifact.traceRun===undefined&&artifact.project===dataset.project&&
  artifact.lineage?.snapshotId===lineage.snapshotId&&artifact.lineage.snapshotSha256===lineage.snapshotSha256&&
  artifact.lineage.sourceCheckout===lineage.sourceCheckout&&artifact.lineage.artifactSha256===artifact.sha256;
}

function assertQualityAttachment(dataset:RecordMap["dataset"],artifact:RecordMap["artifact"]){
 if(!dataset.lineage||!matchesQualityAttachment(dataset,artifact)){
  throw new Error("Approved quality report attachment is unavailable.");
 }
 return dataset.lineage;
}

export function validateQualityReport(value:unknown,dataset:RecordMap["dataset"],artifact:RecordMap["artifact"]){
 const lineage=assertQualityAttachment(dataset,artifact);
 const report=approvedQualityReport.parse(value);
 if(artifact.id!==QUALITY_REPORT_PREFIX+report.reportId||report.project!==dataset.project||report.datasetId!==dataset.id||
    report.sourceCheckout!==lineage.sourceCheckout||report.snapshotId!==lineage.snapshotId||
    report.snapshotSha256!==lineage.snapshotSha256||report.checks.some(check=>check.taskId&&!dataset.taskIds?.includes(check.taskId))){
  throw new Error("Approved quality report scope differs from its dataset.");
 }
 return report;
}

export async function loadQualityReport(source:ResearchDataSource,dataset:RecordMap["dataset"],id:string,signal:AbortSignal){
 if(!isQualityArtifactId(id)||!dataset.artifactIds?.includes(id)||dataset.project==="offsec-gym"){
  throw new Error("Approved quality report attachment is unavailable.");
 }
 const artifacts=await source.list("artifact",{id,project:dataset.project,size:1},signal);
 signal.throwIfAborted();
 const artifact=artifacts.rows[0];
 if(artifacts.count!==1||!artifact||artifact.id!==id)throw new Error("Approved quality report attachment is unavailable.");
 assertQualityAttachment(dataset,artifact);
 const verified=await source.download(artifact,signal);
 signal.throwIfAborted();
 if(verified.size!==artifact.bytes||verified.size>QUALITY_REPORT_BYTES)throw new Error("Approved quality report size differs from its attachment.");
 const report=validateQualityReport(JSON.parse(await verified.text()),dataset,artifact);
 const idList=[...new Set(report.checks.flatMap(check=>check.taskId?[check.taskId]:[]))];
 if(idList.length){
  const tasks=await source.list("task",{ids:idList,project:dataset.project,size:25},signal);
  signal.throwIfAborted();
  if(tasks.count!==idList.length||idList.some(id=>!tasks.rows.some(task=>task.id===id&&task.project===dataset.project&&task.split!=="heldout"&&
     task.lineage?.snapshotId===report.snapshotId&&task.lineage.snapshotSha256===report.snapshotSha256&&task.lineage.sourceCheckout===report.sourceCheckout))){
   throw new Error("An approved quality report task is unavailable.");
  }
 }
 signal.throwIfAborted();
 return {report,digest:artifact.sha256};
}
