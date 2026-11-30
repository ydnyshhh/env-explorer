import { z } from "zod";

export const slugs = ["policy-shift","rewardhack-gym","synthetic-workspace-gym","offsec-gym"] as const;
export const slugSchema = z.enum(slugs);
export type Slug = z.infer<typeof slugSchema>;
const short = z.string().min(1).max(800);
const id = z.string().min(1).max(200).regex(/^[A-Za-z0-9_:/.-]+$/);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const source = z.strictObject({path:z.string().regex(/^(?!\/)(?!.*(?:^|\/)\.\.?\/)[\w. /-]+$/),start:z.number().int().positive(),end:z.number().int().positive().optional()}).refine(ref => !ref.end || ref.end >= ref.start);
const base = {project:slugSchema,id,source};
export const project = z.strictObject({slug:slugSchema,title:short,sha:z.string().regex(/^[a-f0-9]{40}$/),question:short,method:short,limits:short,license:short,icon:short,domain:short,source});
export const environment = z.strictObject({...base,key:id,title:short,version:short,track:short,family:short,objective:short,io:short,evaluation:short});
export const metric = z.strictObject({group:short,label:short,value:z.number().nullable(),unit:short,numerator:z.number().int().nonnegative().nullable(),denominator:z.number().int().nonnegative().nullable(),missingReason:short.optional()}).refine(m=>(m.unit!=="fraction"||m.value===null||(m.value>=0&&m.value<=1))&&(m.denominator!==0||m.value===null)&&(m.numerator===null||(m.denominator!==null&&m.numerator<=m.denominator)));
export const study = z.strictObject({...base,title:short,summary:short,protocol:short,limits:short,evidence:z.enum(["Public aggregate","Scripted fixture","Documented QA","Approved aggregate","Local evidence"]),model:short.nullable(),date:z.iso.date().nullable(),metrics:z.array(metric).max(400)});
export const dataset = z.strictObject({...base,title:short,population:short,qualification:short,split:short.optional(),license:short.optional(),format:short.optional(),artifactIds:z.array(id).max(50).optional(),taskIds:z.array(id).max(25).optional()});
export const graph = z.strictObject({...base,title:short,original:source,nodes:z.array(z.strictObject({id,label:short,boundary:z.enum(["Agent view","Runtime","Trusted evaluator","Artifact"]),summary:short})).min(1).max(24),edges:z.array(z.strictObject({from:id,to:id,label:short})).max(80),steps:z.array(z.strictObject({title:short,description:short,nodes:z.array(id).min(1).max(24)})).min(1).max(30)}).refine(g => {
 const keys = new Set(g.nodes.map(n=>n.id));
 const edges = new Set(g.edges.map(e=>e.from+"|"+e.to));
 return keys.size===g.nodes.length && edges.size===g.edges.length && g.edges.every(e=>keys.has(e.from)&&keys.has(e.to)) && g.steps.every(s=>s.nodes.every(n=>keys.has(n)));
});
export const artifact = z.strictObject({...base,title:short,bucket:z.literal("research-artifacts"),objectPath:z.string().regex(/^approved\/[a-z0-9-]+\/[a-f0-9]{64}\/[a-f0-9]{64}\.(txt|json|jsonl|csv|gz|parquet)$/),bytes:z.number().int().positive().max(20_000_000),sha256,format:z.enum(["txt","json","jsonl","csv","gz","parquet"])});
export const task = z.strictObject({...base,title:short,environment:id,family:short,version:short,seed:z.number().int().nullable(),difficulty:short.nullable(),split:z.enum(["train","validation","test","showcase","development"]).nullable(),variant:short.nullable(),group:id.optional(),evaluator:id.optional(),protocol:id.optional(),qa:z.enum(["pass","fail","pending","not_evaluated","not_applicable"]),prompt:z.string().max(32000),observation:z.string().max(32000),evaluation:short,previews:z.array(z.strictObject({path:z.string().regex(/^(?!\/)(?!.*(?:^|\/)\.)[\w /.-]+$/),text:z.string().max(32000),bytes:z.number().int().nonnegative()})).max(16),artifactIds:z.array(id).max(50)});
export const run = z.strictObject({...base,title:short,study:id,task:id.nullable(),status:short,sourceStatus:short,termination:short.nullable(),validGrade:z.boolean().nullable(),completeness:z.enum(["complete","partial","unavailable"]),metrics:z.array(metric).max(80)});
export const event = z.strictObject({...base,run:id,sequence:z.number().int().nonnegative(),category:short,summary:short,elapsed:z.number().nonnegative().nullable(),timestamp:z.iso.datetime({offset:true}).nullable(),outcome:short.nullable()});
export const catalog = z.strictObject({schemaVersion:z.literal("1.0"),projects:z.array(project).max(4),environments:z.array(environment).max(250),studies:z.array(study).max(250),datasets:z.array(dataset).max(250),graphs:z.array(graph).max(100)});
const logicalId=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
export const reviewLineage=z.strictObject({
 schemaVersion:z.literal("1.0"),
 snapshotId:logicalId,
 snapshotSha256:sha256,
 artifactId:logicalId,
 artifactSha256:sha256,
 sourceCheckout:z.string().regex(/^[a-f0-9]{40}$/),
 protocol:logicalId,
 projectionVersion:z.literal("prepare-review/1.0"),
});
export type ReviewLineage=z.infer<typeof reviewLineage>;
export const legacySchemas={project,environment,study,dataset,graph,task,run,event,artifact};
const lineage={lineage:reviewLineage.optional()};
export const schemas={...legacySchemas,study:study.extend(lineage),dataset:dataset.extend(lineage),
 task:task.extend(lineage),run:run.extend(lineage),artifact:artifact.extend(lineage)};
export type Kind=keyof typeof schemas;
export type RecordMap = { [K in Kind]: z.infer<(typeof schemas)[K]> & (K extends "task"?{previewCount?:number}:unknown) };
export type Catalog=z.infer<typeof catalog>;
export type Source=z.infer<typeof source>;
export const offline = z.strictObject({schemaVersion:z.literal("1.0"),collection:z.literal("arim-labs"),records:z.array(z.strictObject({kind:z.enum(["project","environment","study","dataset","graph","task","run","event","artifact"]),body:z.unknown()})).max(5000)});
const localOrigin=z.strictObject({path:source.shape.path,sha256,checkout:z.string().regex(/^[a-f0-9]{40}$/),line:z.number().int().positive().optional()});
export type LocalOrigin=z.infer<typeof localOrigin>;
export const localEvidence=z.strictObject({schemaVersion:z.literal("1.0"),collection:z.literal("local-research"),
 records:z.array(z.strictObject({kind:z.enum(["task","run","event","study","dataset"]),body:z.unknown()})).max(20000),
 origins:z.record(z.string().max(320),localOrigin),
 datasetMembers:z.record(z.string().max(240),z.array(id).max(5000)).optional(),
 traceBundles:z.record(z.string().max(240),sha256).optional()});
export const localTrace = z.strictObject({
 project:slugSchema,run:id,
 events:z.array(z.strictObject({
  sequence:z.number().int().nonnegative(),
  fields:z.array(z.strictObject({label:short,value:z.string().max(600)})).max(18),
  excerpts:z.array(z.strictObject({label:short,text:z.string().max(6000),truncated:z.boolean()})).max(12)
 })).max(3000)
}).refine(bundle=>new Set(bundle.events.map(row=>row.sequence)).size===bundle.events.length);
export type LocalTrace=z.infer<typeof localTrace>;
