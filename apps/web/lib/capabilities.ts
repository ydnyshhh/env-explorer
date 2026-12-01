import {z} from "zod";
import rawEvidence from "./capability-evidence.json";
import {slugSchema,slugs,source,type Catalog,type RecordMap,type Slug} from "./contracts";

export const capabilityDefinitions = [
 {id:"multi_turn_tool_use",label:"Multi-turn tool use",group:"Agent interaction",definition:"The environment connects repeated tool actions to returned observations within an episode."},
 {id:"stateful_execution",label:"Stateful execution",group:"Agent interaction",definition:"Actions read or update logical state carried across the episode."},
 {id:"dynamic_constraints",label:"Dynamic constraints",group:"Agent interaction",definition:"Active permissions, requirements, or enforced constraints can change within an episode."},
 {id:"long_horizon_tasks",label:"Long-horizon task support",group:"Agent interaction",definition:"Tasks can require dependent steps across a bounded interaction horizon."},
 {id:"procedural_generation",label:"Procedural generation",group:"Generation",definition:"Seeds or specification parameters can generate materially different task instances."},
 {id:"reward_integrity",label:"Reward integrity research",group:"Evaluation",definition:"The environment studies agreement between the optimization reward and intended or independent outcomes."},
 {id:"independent_verification",label:"Independent verification",group:"Evaluation",definition:"A trusted evaluator, replay system, or validator determines the result separately from the agent's declaration."},
 {id:"artifact_generation",label:"Artifact generation",group:"Outputs",definition:"The task asks for a concrete structured output, file, or state artifact made or changed by the agent."},
 {id:"counterfactual_branching",label:"Counterfactual branching",group:"Research methods",definition:"An implemented subsystem resumes comparable intermediate states and evaluates controlled alternate continuations."},
] as const;

export const technicalProperties = [
 {id:"runtime",label:"Runtime",definition:"Execution engine and supported episode backends."},
 {id:"observation_space",label:"Observation space",definition:"Instructions, public observations, and other inputs visible to the agent."},
 {id:"action_space",label:"Action space",definition:"Supported action or output surface."},
 {id:"reward_type",label:"Reward type",definition:"Reported scoring contract and how its components relate."},
 {id:"state_persistence",label:"State persistence",definition:"State carried within an attempt and what a fresh execution resets."},
 {id:"difficulty_control",label:"Difficulty control",definition:"Declared difficulty, complexity, or workload controls."},
 {id:"reproducibility",label:"Reproducibility",definition:"Repeatable task construction and provenance for observed executions."},
 {id:"isolation_trust_boundary",label:"Isolation and trust boundary",definition:"Separation of agent inputs, writable state, and trusted evaluation."},
 {id:"framework_integrations",label:"Framework integrations",definition:"Implemented framework support and local programmatic surfaces."},
] as const;

export type CapabilityId = (typeof capabilityDefinitions)[number]["id"];
export type TechnicalPropertyId = (typeof technicalProperties)[number]["id"];
export const capabilityStatusLabels = {
 core:"Core capability",
 partial:"Partial / scenario-specific",
 not_primary:"Not a primary feature",
 unverified:"Not verified",
} as const;
export type CapabilityStatus = keyof typeof capabilityStatusLabels;
export const capabilityStatusDescriptions: Record<CapabilityStatus,string> = {
 core:"Integral to the stated implementation scope.",
 partial:"Supported in specific tracks, scenarios or configurations, or with documented limits.",
 not_primary:"The audited scope does not offer this as a primary supported mechanism.",
 unverified:"Evidence is missing, proposed, insufficient or pinned to a different revision.",
};

const identifier = z.string().min(1).max(80).regex(/^[a-z][a-z0-9-]*$/);
const label = z.string().min(2).max(160).refine(value=>value===value.trim());
const note = z.string().min(16).max(600).refine(value=>value===value.trim());
const referenceKey = z.string().max(80).regex(/^[a-z][a-zA-Z0-9]*$/);
const boundedSources = z.array(referenceKey).max(6);
const safePath = source.shape.path.max(220).refine(path=>
 path.split("/").every(segment=>segment!==""&&segment!=="."&&segment!==".."&&segment.trim()===segment));
const evidenceSource = z.strictObject({
 path:safePath,
 start:z.number().int().positive().max(100_000),
 end:z.number().int().positive().max(100_000).optional(),
 evidenceKind:z.enum(["implementation","contract","test","documentation"]),
}).refine(ref=>ref.end===undefined||(ref.end>=ref.start&&ref.end-ref.start<100));
const capabilityScope = z.strictObject({
 id:identifier,
 level:z.enum(["project","track","family","environment"]),
 label,
 track:label.optional(),
 family:label.optional(),
 environmentKeys:z.array(z.string().min(1).max(200).regex(/^[A-Za-z0-9_:/.-]+$/)).min(1).max(60).optional(),
 versionLabels:z.array(label).min(1).max(12).optional(),
});
const claimFields = {scopeId:identifier,limitations:note,sources:boundedSources};
const claimRow = z.strictObject({
 ...claimFields,
 id:z.enum(capabilityDefinitions.map(row=>row.id)),
 status:z.enum(["core","partial","not_primary","unverified"]),
 explanation:note,
});
const technicalRow = z.strictObject({
 ...claimFields,
 id:z.enum(technicalProperties.map(row=>row.id)),
 availability:z.enum(["documented","unverified"]),
 summary:note,
});
const projectEvidence = z.strictObject({
 project:slugSchema,
 revisionSha256:z.string().regex(/^[a-f0-9]{64}$/),
 scopes:z.array(capabilityScope).min(1).max(25),
 references:z.record(referenceKey,evidenceSource),
 capabilities:z.array(claimRow).min(capabilityDefinitions.length).max(180),
 technical:z.array(technicalRow).min(technicalProperties.length).max(180),
});
const manifestSchema = z.strictObject({
 schemaVersion:z.literal("1.0"),
 projects:z.array(projectEvidence).length(slugs.length),
});

export type CapabilityScope = z.infer<typeof capabilityScope>;
export type CapabilitySource = z.infer<typeof evidenceSource> & {revision:string};
export type CapabilityProject = Pick<RecordMap["project"],"slug"|"sha"> & {revisionVerified:boolean};

type Environment = Pick<RecordMap["environment"],"project"|"key"|"version"|"track"|"family">;
type PublishedClaim = {
 project:Slug;
 projectRevision:string;
 scope:CapabilityScope;
 limitations:string;
 sources:CapabilitySource[];
};
export type CapabilityClaim = PublishedClaim & {capabilityId:CapabilityId;status:CapabilityStatus;explanation:string};
export type TechnicalCharacteristic = PublishedClaim & {propertyId:TechnicalPropertyId;availability:"documented"|"unverified";summary:string};

export function matchesCapabilityScope(scope:CapabilityScope,environment:Environment){
 return scope.level==="project"||(
  !!scope.environmentKeys?.includes(environment.key)&&
  !!scope.versionLabels?.includes(environment.version)&&
  (!scope.track||scope.track===environment.track)&&(!scope.family||scope.family===environment.family)
 );
}

export function parseCapabilityEvidence(input:unknown,catalog?:Pick<Catalog,"projects"|"environments">) {
 const manifest=manifestSchema.parse(input);
 if(manifest.projects.some((entry,index)=>entry.project!==slugs[index]))throw new Error("Unexpected capability project order or identity.");
 for(const entry of manifest.projects) {
  const scopes=new Map(entry.scopes.map(scope=>[scope.id,scope]));
  if(scopes.size!==entry.scopes.length||scopes.get("project")?.level!=="project")throw new Error("Duplicate or missing capability scope.");
  if(Object.keys(entry.references).length>60)throw new Error("Too many capability source references.");
  if(catalog&&catalog.projects.filter(project=>project.slug===entry.project).length!==1)throw new Error("Capability project is missing from the source catalog.");
  for(const scope of entry.scopes) {
   const {level,id,track,family,environmentKeys,versionLabels}=scope;
   if(level==="project"){
    if(id!=="project"||track||family||environmentKeys||versionLabels)throw new Error("Invalid project capability scope.");
    continue;
   }
   if(!environmentKeys||!versionLabels||new Set(environmentKeys).size!==environmentKeys.length||
      new Set(versionLabels).size!==versionLabels.length||
      environmentKeys.some(key=>!key.startsWith(entry.project+":"))||
      (level==="track"&&(!track||family))||(level==="family"&&(!track||!family))||
      (level==="environment"&&environmentKeys.length!==1))throw new Error("Invalid versioned capability scope.");
   if(catalog) {
    const environments=catalog.environments.filter(environment=>environment.project===entry.project&&matchesCapabilityScope(scope,environment));
    if(environments.length!==environmentKeys.length||versionLabels.some(version=>!environments.some(environment=>environment.version===version))) {
     throw new Error("Capability scope references an unknown environment or version.");
    }
   }
  }
  const usedScopes=new Set<string>();
  const usedReferences=new Set<string>();
  for(const [rows,definitions] of [[entry.capabilities,capabilityDefinitions],[entry.technical,technicalProperties]] as const) {
   const identities=new Set<string>();
   const exactMatches=new Set<string>();
   for(const row of rows) {
    const identity=row.id+"/"+row.scopeId;
    const scope=scopes.get(row.scopeId);
    if(!scope||identities.has(identity))throw new Error("Duplicate or invalid capability claim identity.");
    usedScopes.add(row.scopeId);
    identities.add(identity);
    for(const environment of scope.environmentKeys??[]) {
     const exactIdentity=row.id+"/"+environment;
     if(exactMatches.has(exactIdentity))throw new Error("Ambiguous scoped capability claim.");
     exactMatches.add(exactIdentity);
    }
    const availability="status" in row?row.status:row.availability;
    if((availability!=="unverified"&&!row.sources.length)||new Set(row.sources).size!==row.sources.length||
       row.sources.some(ref=>!Object.hasOwn(entry.references,ref)))throw new Error("Capability claim has missing or invalid source references.");
    for(const ref of row.sources)usedReferences.add(ref);
   }
   if(definitions.some(row=>!identities.has(row.id+"/project")))throw new Error("Missing project-level capability claim.");
  }
  if(usedScopes.size!==scopes.size||usedReferences.size!==Object.keys(entry.references).length)
   throw new Error("Capability manifest contains unused scopes or source references.");
 }
 return manifest;
}

export const capabilityEvidence=parseCapabilityEvidence(rawEvidence);
const evidenceByProject=new Map(capabilityEvidence.projects.map(entry=>[entry.project,entry]));

export async function verifyCapabilityProject(project:Pick<RecordMap["project"],"slug"|"sha">):Promise<CapabilityProject>{
 const expected=catalogRevisionAttestation(project.slug);
 let revisionVerified=false;
 if(expected&&/^[a-f0-9]{40}$/.test(project.sha)&&globalThis.crypto?.subtle) {
  try {
   const bytes=new TextEncoder().encode(project.sha);
   const digest=new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes));
   revisionVerified=Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("")===expected;
  } catch {
   // Public citations stay unverified if the browser cannot attest the active source.
  }
 }
 return {slug:project.slug,sha:project.sha,revisionVerified};
}

function catalogRevisionAttestation(project:Slug) {
 return evidenceByProject.get(project)?.revisionSha256;
}

function verifiedEvidence(project:CapabilityProject){
 return project.revisionVerified?evidenceByProject.get(project.slug):undefined;
}

function resolvedClaim(project:CapabilityProject,entry:z.infer<typeof projectEvidence>,scope:CapabilityScope,row:z.infer<typeof claimRow>):CapabilityClaim {
 return {...publishedMetadata(project,entry,scope,row),capabilityId:row.id,status:row.status,explanation:row.explanation};
}

function publishedMetadata(project:CapabilityProject,entry:z.infer<typeof projectEvidence>,scope:CapabilityScope,row:{limitations:string;sources:string[]}):PublishedClaim {
 return {
  project:project.slug,projectRevision:project.sha,scope,limitations:row.limitations,
  sources:row.sources.map(key=>({...entry.references[key],revision:project.sha})),
 };
}

function scopeForRow(entry:z.infer<typeof projectEvidence>,rows:readonly {scopeId:string}[],environment?:Environment){
 return entry.scopes.find(scope=>rows.some(row=>row.scopeId===scope.id)&&(
  environment ? scope.level!=="project"&&matchesCapabilityScope(scope,environment) : scope.level==="project"
 ));
}

function missingMetadata(project:CapabilityProject,environment?:Environment):PublishedClaim {
 return {
  project:project.slug,projectRevision:project.sha,sources:[],
  scope:environment
   ?{id:"environment",level:"environment",label:environment.key,environmentKeys:[environment.key],versionLabels:[environment.version]}
   :{id:"project",level:"project",label:"Active project revision"},
  limitations:project.revisionVerified
   ?"Only explicitly reviewed scope may qualify a versioned environment."
   :"Source references are withheld until the active revision matches the audited source.",
 };
}

function missingExplanation(project:CapabilityProject){
 return project.revisionVerified
  ?"No assertion was reviewed for this exact environment and property."
  :"The active source revision could not be matched to the audited source revision.";
}

export function getCapabilityClaim(project:CapabilityProject,id:CapabilityId,environment?:Environment):CapabilityClaim {
 const entry=verifiedEvidence(project);
 if(entry&&(!environment||environment.project===project.slug)) {
  const rows=entry.capabilities.filter(row=>row.id===id);
  const scope=scopeForRow(entry,rows,environment);
  const row=rows.find(row=>row.scopeId===scope?.id);
  if(row&&scope)return resolvedClaim(project,entry,scope,row);
 }
 return {...missingMetadata(project,environment),capabilityId:id,status:"unverified",explanation:missingExplanation(project)};
}

export function getScopedCapabilityClaims(project:CapabilityProject,id:CapabilityId):CapabilityClaim[] {
 const entry=verifiedEvidence(project);
 if(!entry)return [];
 return entry.scopes.filter(scope=>scope.level!=="project").flatMap(scope=>
  entry.capabilities.filter(row=>row.id===id&&row.scopeId===scope.id).map(row=>resolvedClaim(project,entry,scope,row)));
}

export function getTechnicalCharacteristic(project:CapabilityProject,id:TechnicalPropertyId,environment?:Environment):TechnicalCharacteristic {
 const entry=verifiedEvidence(project);
 if(entry&&(!environment||environment.project===project.slug)) {
  const rows=entry.technical.filter(row=>row.id===id);
  const scope=scopeForRow(entry,rows,environment);
  const row=rows.find(row=>row.scopeId===scope?.id);
  if(row&&scope)return {...publishedMetadata(project,entry,scope,row),propertyId:id,availability:row.availability,summary:row.summary};
 }
 return {...missingMetadata(project,environment),propertyId:id,availability:"unverified",summary:missingExplanation(project)};
}

export function hasVerifiedDifference(statuses:readonly CapabilityStatus[]) {
 return new Set(statuses.filter(status=>status!=="unverified")).size>1;
}

export function filterCapabilityDefinitions(query:string,group:string,projects:readonly CapabilityProject[],differencesOnly:boolean) {
 const search=query.trim().toLowerCase();
 return capabilityDefinitions.filter(row=>
  (!group||row.group===group)&&(!search||(row.label+" "+row.definition).toLowerCase().includes(search))&&
  (!differencesOnly||hasVerifiedDifference(projects.map(project=>getCapabilityClaim(project,row.id).status))));
}
