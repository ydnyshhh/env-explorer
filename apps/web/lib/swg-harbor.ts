export const swgHarborFamilies={
 tabular:{
  title:"Tabular",
  scenarios:["monthly_segment_report","channel_status_pivot","weekly_refund_rollup","supplier_restock_summary","account_event_program_synthesis"],
 },
 script_repair:{
  title:"Script repair",
  scenarios:["inventory_report","path_batch","csv_schema_drift","timestamp_normalization","team_roster_export"],
 },
 pipeline:{
  title:"Pipeline",
  scenarios:["team_hours_pipeline","sales_csv_pipeline","artifact_stitch_pipeline","quality_gate_pipeline"],
 },
 retrieval_workspace:{
  title:"Retrieval workspace",
  scenarios:["service_config_reconciliation","migration_plan_bundle","incident_report_bundle","client_adapter_sync","client_adapter_policy_sync","versioned_client_migration"],
 },
 composite_workspace:{
  title:"Composite workspace",
  scenarios:["retrieval_guided_pipeline_repair"],
 },
} satisfies Record<string,{title:string;scenarios:string[]}>;

const difficultyFiveScenarios=new Set(["account_event_program_synthesis","client_adapter_policy_sync","versioned_client_migration"]);
export const swgHarborSources={
 generated:"Generate synthetic tasks",
 existing:"Existing workspace or Prime pack",
 split:"Local split manifest",
 frozen:"Packaged manifest",
} as const;

export function swgHarborFamily(family:string){
 return Object.hasOwn(swgHarborFamilies,family)?swgHarborFamilies[family as keyof typeof swgHarborFamilies]:undefined;
}

export function swgScenarioDifficulties(scenario:string){
 return difficultyFiveScenarios.has(scenario)?["5"]:["1","2","3","4","5"];
}

export function swgHarborScope(params:Pick<URLSearchParams,"get">){
 const source=params.get("source")??"generated";
 if(!Object.hasOwn(swgHarborSources,source))return undefined;
 const family=params.get("family")??"";
 const scenario=params.get("scenario")??"";
 const difficulty=params.get("difficulty")??"";
 const seed=params.get("seed")??"";
 if(source!=="generated"&&(family||scenario||difficulty||seed))return undefined;
 const familyInfo=swgHarborFamily(family);
 if((family&&!familyInfo)||(scenario&&!familyInfo?.scenarios.includes(scenario)))return undefined;
 const difficulties=swgScenarioDifficulties(scenario);
 if(difficulty&&!difficulties.includes(difficulty))return undefined;
 const seeds=seed||"42";
 if(seeds.length>120||!/^\d{1,15}(?:,\d{1,15})*$/.test(seeds))return undefined;
 const trialSeeds=new Set(seeds.split(",").map(Number));
 if(source==="generated"&&trialSeeds.size!==seeds.split(",").length)return undefined;
 const sourceArguments={
  generated:[family&&"--families "+family,scenario&&"--scenario "+scenario,
   "--difficulties "+(difficulty||difficulties.join(",")),"--seeds "+seeds].filter(Boolean).join(" "),
  existing:'--existing-environments "${EXPLORER_SWG_SOURCE:?Set EXPLORER_SWG_SOURCE to a workspace or pack path}"',
  split:'--split-manifest "${EXPLORER_SWG_SOURCE:?Set EXPLORER_SWG_SOURCE to a manifest path}"',
  frozen:'--frozen-manifest "${EXPLORER_SWG_SOURCE:?Set EXPLORER_SWG_SOURCE to a packaged manifest name}"',
 } as const;
 return {source:source as keyof typeof swgHarborSources,family,scenario,difficulty,seed:seeds,
  trials:source==="generated"?(family?1:Object.keys(swgHarborFamilies).length)*(difficulty?1:difficulties.length)*trialSeeds.size:undefined,
  exportArguments:sourceArguments[source as keyof typeof swgHarborSources]};
}

export type SwgHarborScope=NonNullable<ReturnType<typeof swgHarborScope>>;
