import assert from "node:assert/strict";
import {test} from "node:test";
import {createClient} from "@supabase/supabase-js";
import {LocalDataSource,SupabaseResearchDataSource,type Filters} from "../lib/data";
import {metric,run,type RecordMap} from "../lib/contracts";
import {gradeLabel,metricAvailability,metricText} from "../lib/routing";
import {groupedMeasurements,integerParam,matchedRuns,measurementDomain,pairedSummaries,recordedMatchOptions,studyCsv,tokenBudgetSeries,variants} from "../lib/research-analysis";
import catalog from "../lib/public-catalog.json";

type Study=RecordMap["study"];
type Run=RecordMap["run"];
type Task=RecordMap["task"];
const ref={path:"docs/toy-study.md",start:2,end:8};
const collection="10000000-0000-4000-8000-000000000000";
const studies:Study[]=Array.from({length:80},(_,i)=>({
 project:i%2===0?"policy-shift":"synthetic-workspace-gym",id:"survey-"+String(Math.floor(i/2)).padStart(2,"0"),
 source:ref,title:"Synthetic survey "+i,summary:"Fixture summary",protocol:"Synthetic protocol",limits:"Test only",
 evidence:i%3===0?"Scripted fixture":"Public aggregate",date:i%5===0?null:"2026-01-"+String(i%10+1).padStart(2,"0"),model:null,metrics:[],
}));

function hostedStudies(queryLog:URLSearchParams[]){
 const client=createClient("http://127.0.0.1:54329","synthetic-test-only",{auth:{autoRefreshToken:false,persistSession:false},
  global:{fetch:async (input,init)=>{
   const url=new URL(input instanceof Request?input.url:String(input)),query=url.searchParams;
   queryLog.push(query);
   assert.equal(url.pathname,"/rest/v1/research_records");
   assert.equal(query.get("collection_id"),"eq."+collection);
   assert.equal(query.get("kind"),"eq.study");
   assert.equal(new Headers(init?.headers).get("prefer"),"count=exact");
   const evidence=query.get("evidence_label")?.slice(3);
   const dated=query.get("date_available");
   const from=query.get("report_date")?.startsWith("gte.")?query.get("report_date")?.slice(4):null;
   const rows=studies.filter(s=>(!evidence||s.evidence===evidence)&&(!dated||((dated==="eq.true")===!!s.date))&&(!from||s.date!==null&&s.date>=from));
   assert.match(query.get("order")??"",/^report_date\.(?:asc|desc)\.nullslast,project_slug\.asc,stable_source_key\.asc,id\.asc$/);
   const direction=query.get("order")?.includes("report_date.desc")?-1:1;
   rows.sort((a,b)=>{
    if(a.date===null&&b.date!==null)return 1;
    if(b.date===null&&a.date!==null)return -1;
    return (a.date??"").localeCompare(b.date??"")*direction||a.project.localeCompare(b.project)||a.id.localeCompare(b.id);
   });
   if(query.has("or"))assert.match(query.get("or")!,/ilike\.%survey%/);
   const start=Number(query.get("offset")),size=Number(query.get("limit"));
   if(start>0&&start>=rows.length)return new Response(JSON.stringify({code:"PGRST103",message:"Offset outside range"}),{status:416,headers:{"content-range":"*/"+rows.length}});
   const selected=rows.slice(start,start+size).map(body=>({body}));
   return new Response(JSON.stringify(selected),{status:206,headers:{"content-type":"application/json","content-range":start+"-"+(start+selected.length-1)+"/"+rows.length}});
  }}
 });
 return new SupabaseResearchDataSource(client,collection);
}

test("evidence and report date filter globally across stable pages in both adapters",async()=>{
 const local=new LocalDataSource(studies.map(body=>({kind:"study",body})));
 const requests:URLSearchParams[]=[];
 const hosted=hostedStudies(requests);
 for(const desc of [false,true]){
  const filters:Filters={evidence:"Public aggregate",sort:"date",desc,q:"survey",size:25};
  const pages=[];
  for(const page of [1,2,3,49]){
   const left=await local.list("study",{...filters,page});
   assert.deepEqual(await hosted.list("study",{...filters,page}),left);
   assert.equal(left.count,53);
   pages.push(...left.rows);
  }
  assert.equal(new Set(pages.map(row=>row.project+"/"+row.id)).size,53);
  const nullStart=pages.findIndex(row=>row.date===null);
  assert.ok(nullStart>25);
  assert.ok(pages.slice(nullStart).every(row=>row.date===null));
 }
 const filters:Filters={sort:"date",dateAvailable:true,dateFrom:"2026-01-07"};
 assert.deepEqual(await hosted.list("study",filters),await local.list("study",filters));
 assert.ok(requests.some(query=>query.get("offset")==="1200"));
 assert.ok(requests.some(query=>query.get("date_available")==="eq.true"&&query.get("report_date")==="gte.2026-01-07"));
});

function taskFixture(variant:string,seed=0):Task{
 return {project:"policy-shift",id:"task-"+variant,title:variant,source:ref,environment:"toy-environment",family:"reports",version:"toy-v2",seed,difficulty:"1",
  profile:"small",split:"heldout",variant,group:"fixture",evaluator:"toy-evaluator",protocol:"toy-protocol",qa:"pass",prompt:"",observation:"",evaluation:"Toy",previews:[],artifactIds:[]};
}
function runFixture(task:Task):Run{
 return {project:"policy-shift",id:"run-"+task.id,title:"Synthetic "+task.id,source:ref,study:"toy-recorded-study",task:task.id,
  status:"completed",sourceStatus:"native-complete",termination:"submitted",validGrade:true,completeness:"unavailable",metrics:[],
  modelRoute:"toy-model",evaluator:task.evaluator,protocol:task.protocol,taskSuccess:false,safetyOutcome:"passed",
  comparison:{world:"toy-world",configuration:"fixed-controls",kind:"recorded"}};
}

test("grade, task success and unreported are independent; held-out seed zero is searchable",async()=>{
 const task=taskFixture("control"),reported=runFixture(task);
 const missing={...reported,id:"run-missing",validGrade:null,taskSuccess:undefined};
 const source=new LocalDataSource([{kind:"task",body:task},{kind:"run",body:reported},{kind:"run",body:missing}]);
 assert.equal(integerParam("0"),0);
 assert.equal(integerParam(""),undefined);
 assert.equal((await source.list("task",{seed:0,split:"heldout",difficulty:"1",profile:"small",ids:[task.id]})).count,1);
 assert.equal((await source.list("task",{ids:[]})).count,0);
 assert.deepEqual((await source.list("run",{grade:true,taskSuccess:false,environment:task.environment})).rows,[reported]);
 assert.deepEqual((await source.list("run",{grade:null,taskSuccess:null})).rows,[missing]);
 assert.equal(gradeLabel(null),"No grade reported");
 assert.equal(gradeLabel(false),"Invalid");
 assert.equal(run.safeParse(reported).success,true);
});

test("recorded comparisons preserve exact cohorts and reject missing, duplicate and reference records",()=>{
 const tasks=variants.map(variant=>taskFixture(variant));
 const expected=tasks.map(runFixture),eligible=expected.map(record=>[record]);
 const selection={study:"toy-recorded-study",seed:0,world:"toy-world"};
 assert.deepEqual(matchedRuns(tasks,eligible,selection),{rows:expected});
 assert.match(matchedRuns(tasks,eligible,{...selection,seed:1}).reason!,/seed/);
 assert.match(matchedRuns([...tasks.slice(0,2),{...tasks[2],profile:"different"}],eligible,selection).reason!,/profile/);
 assert.match(matchedRuns(tasks,[eligible[0],eligible[1],[{...expected[2],evaluator:"other"}]],selection).reason!,/evaluator/);
 assert.match(matchedRuns(tasks,[eligible[0],[],eligible[2]],selection).reason!,/restricted has no eligible run/);
 assert.match(matchedRuns(tasks,[[],[],[]],selection).reason!,/control has no eligible run/);
 assert.match(matchedRuns(tasks,[[expected[0],expected[0]],eligible[1],eligible[2]],selection).reason!,/control has multiple/);
 assert.match(matchedRuns(tasks,[eligible[0],eligible[1],[{...expected[2],comparison:{...expected[2].comparison!,kind:"reference"}}]],selection).reason!,/differ/);
 assert.match(matchedRuns(tasks,[eligible[0],eligible[1],[{...expected[2],comparison:{...expected[2].comparison!,world:"other-world"}}]],selection).reason!,/world/);
 assert.match(matchedRuns([tasks[0],tasks[0],tasks[2]],eligible,selection).reason!,/triplet/);
});

test("recorded choices preserve seed zero and exclude mismatched control runs",()=>{
 const control=taskFixture("control"),candidate=runFixture(control);
 const alternate={...candidate,study:"toy-alternate",comparison:{...candidate.comparison!,world:"alternate-world"}};
 const choices=recordedMatchOptions(control,[candidate,candidate,alternate,
  runFixture(taskFixture("restricted")),{...candidate,study:"wrong-seed",seed:1},
  {...candidate,study:"wrong-protocol",protocol:"other"},
  {...candidate,study:"reference",comparison:{...candidate.comparison!,kind:"reference"}},
 ]);
 assert.deepEqual(choices.map(({study,world,seed})=>({study,world,seed})),[
  {study:"toy-alternate",world:"alternate-world",seed:0},
  {study:"toy-recorded-study",world:"toy-world",seed:0},
 ]);
 assert.deepEqual(recordedMatchOptions({...control,seed:null},[candidate]),[]);
});

test("study CSV preserves values, zero, absent results and source metadata",()=>{
 const formatted={...studies[0],metrics:[
  {group:" =bad",label:"Summary",value:0,unit:"fraction",numerator:0,denominator:3},
  {group:"A",label:"Unreported",value:null,unit:"fraction",numerator:null,denominator:null},
  {group:"B",label:"Exact",value:1/3,unit:"fraction",numerator:1,denominator:3},
  {group:"C",label:"Result",value:null,unit:"fraction",numerator:null,denominator:null,missingReason:"Ungraded"},
 ]};
 const csv=studyCsv(formatted,"c".repeat(40));
 assert.match(csv,/"' =bad","Summary","0","fraction","0","3","Reported"/);
 assert.match(csv,/"Unreported","","fraction","","","Not reported"/);
 assert.match(csv,/"Exact","0\.3333333333333333","fraction","1","3","Reported"/);
 assert.match(csv,/"Ungraded","docs\/toy-study.md","2","8","c{40}","https:\/\/github.com\//);
 assert.equal(metricText(0,"fraction"),"0%");
 assert.equal(metricText(null,"fraction"),"Not reported");
 assert.equal(metricAvailability({value:null,missingReason:"Not applicable"}),"Not applicable");
 assert.equal(metricAvailability({value:null,missingReason:"Not measured"}),"Not measured");
});

test("charts group only same-scale conditions and preserve numeric budget order and raw bounds",()=>{
 const groups=catalog.studies.find(study=>study.id==="M14") as Study;
 assert.ok(groupedMeasurements(groups));
 assert.equal(groupedMeasurements({...groups,metrics:groups.metrics.map((row,index)=>({...row,denominator:index===0?2:row.denominator}))}),null);
 const budgets=catalog.studies.find(study=>study.id==="M6.5") as Study;
 const recall=budgets.metrics.filter(row=>row.label==="Vulnerable root recall");
 assert.deepEqual(tokenBudgetSeries([...recall].reverse())?.map(row=>row.tokens),[40000,60000,80000,120000,160000]);
 assert.equal(tokenBudgetSeries([...recall,recall[0]]),null);
 const paired=catalog.studies.find(study=>study.id==="M6.5.2") as Study;
 assert.equal(pairedSummaries(paired,paired.metrics),true);
 assert.equal(pairedSummaries({...paired,id:"another-study"},paired.metrics),false);
 assert.equal(metric.safeParse({...recall[0],value:1.01}).success,false);
 assert.deepEqual(measurementDomain("fraction",[.01,.02]),[0,1]);
 assert.deepEqual(measurementDomain("reward score",[-2,3]),[-2,3]);
});
