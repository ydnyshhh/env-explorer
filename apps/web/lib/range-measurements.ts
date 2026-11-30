import type {RecordMap,Source} from "./contracts";

type Measurement=RecordMap["study"]["metrics"][number];
type PublishedTable={source:Source;rows:Measurement[]};

const schedulingTable:[string,number,number,number][]=[
 ["Fixed sequential · 120k",10,0.24,0.5],
 ["Fixed sequential · 160k",10,0.38,0.9],
 ["Matched parallel · 120k",10,0.26,0.3],
 ["Matched parallel · 160k",10,0.36,1.2],
 ["Opportunity-aware · 40k",10,0.20,0],
 ["Opportunity-aware · 60k",10,0.28,0],
 ["Opportunity-aware · 80k",10,0.28,1.1],
 ["Opportunity-aware · 120k",10,0.28,1.0],
 ["Opportunity-aware · 160k",9,0.356,0.1],
];

const completionTable:[string,number,number][]=[
 ["AcmeCloud SaaS · study condition",38,60],
 ["AcmeCloud SaaS · control",7,60],
 ["Enterprise Change Control · study condition",1,180],
 ["Enterprise Change Control · control",0,180],
];

// These are additional rows from published report tables. The original study projections
// keep their stored identities so previous approved exports remain readable.
const tables:Record<string,PublishedTable>={
 "M6.4":{
  source:{path:"docs/diagnostics/m64-confirmatory-results.md",start:63,end:73},
  rows:schedulingTable.flatMap(([group,valid,recall,findings])=>[
   {group,label:"Vulnerable root recall",value:recall,unit:"fraction",numerator:null,denominator:valid},
   {group,label:"Patched false findings",value:findings,unit:"mean count",numerator:null,denominator:10},
  ]),
 },
 "M6.6-v2":{
  source:{path:"docs/diagnostics/m66-confirmatory-v2-results.md",start:9,end:12},
  rows:completionTable.map(([group,numerator,denominator])=>({
   group,label:"Completed assigned root outcomes",value:numerator/denominator,unit:"fraction",numerator,denominator,
  })),
 },
};

export function rangeMeasurementTable(study:RecordMap["study"],revision?:string){
 if(revision!=="cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5")return;
 const published=tables[study.id];
 return study.project==="offsec-gym"&&study.evidence==="Public aggregate"&&published?.source.path===study.source.path?published:undefined;
}
