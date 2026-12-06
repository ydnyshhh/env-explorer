"use client";
import Link from "next/link";
import {ArrowRight} from "lucide-react";
import type {Slug} from "@/lib/contracts";
import {agentSafetyEnvironment,agentSafetyRevision,agentSafetyTasks} from "@/lib/agentsafety";
import {LocalDataSource} from "@/lib/data";
import {href,isReviewerKitIndex,labels,pageNumber,repo} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {usePageRecovery} from "@/lib/use-page-recovery";
import {useUrl} from "@/lib/use-url";
import {Empty,Facts,Heading,Loading,LocalReceipt,Pager,Panel,Problem,Provenance,ReviewReceipt} from "./common";
import {ProjectNav} from "./project-nav";
import {ArtifactList} from "./evidence-artifacts";
import {DatasetRows,DocumentedDatasetScope} from "./dataset-rows";
import {DatasetComposition} from "./dataset-composition";
import {PublishedRangeMeasurements,RangeSamples,rangeDefinitionsId,rangeMeasurementsId} from "./range-evidence";
import {SubmitFilters} from "./record-filters";

export function Datasets({project}:{project?:Slug}){
 const {source}=useResearch();
 const {params,change}=useUrl(),page=pageNumber(params.get("page"));
 const data=useRecords("dataset",{project,q:params.get("q")??undefined,page,size:25});
 usePageRecovery(data.value?.count,page,25,"page");
 return <><Heading title="Datasets" description="Browse documented collections, available task rows and published measurements."/>{project&&<ProjectNav project={project} selected="datasets"/>}
 <Panel title="Dataset profiles"><SubmitFilters path="/datasets/" project={project}/>
 {data.error?<Problem text={data.error}/>:!data.value?<Loading/>:data.value.rows.length?<div className="table-wrap" tabIndex={0}><table aria-label="Dataset catalog"><thead><tr><th scope="col">Dataset</th><th scope="col">Project</th><th scope="col">Documented population</th><th scope="col">Viewer records</th><th scope="col">Qualification</th></tr></thead><tbody>{data.value.rows.map(d=>{
  const count=source instanceof LocalDataSource?source.datasetTaskIds(d).length:d.taskIds?.length??0;
  return <tr key={d.project+"/"+d.id}><td><Link className="table-title" href={href("/dataset/",{project:d.project,id:d.id})}>{d.title}</Link><code className="table-id">{d.id}</code></td><td>{labels[d.project]}</td><td>{d.population}</td><td>{count?count.toLocaleString()+" task rows":d.format??"Source documentation"}</td><td>{d.qualification}</td></tr>;
 })}</tbody></table></div>:<Empty title="No dataset profiles"/>}
 {data.value&&<Pager page={page} count={data.value.count} size={25} onPage={p=>change({page:p})}/>}</Panel></>;
}
export function DatasetDetail({project,id}:{project?:Slug;id:string|null}){
 const {source}=useResearch();
 const {params,change}=useUrl();
 const data=useRecords("dataset",{project,id:id??undefined,size:2},!!id);
 const relatedId=project&&id?localDatasetFor[project+"/"+id]:undefined;
 const related=useRecords("dataset",{project,id:relatedId,size:1},!!relatedId);
 const candidate=data.value?.count===1?data.value.rows[0]:undefined;
 const members=candidate?(source instanceof LocalDataSource?source.datasetTaskIds(candidate):candidate.taskIds??[]):[];
 const visible=useRecords("task",{project:candidate?.project,ids:members,size:1},members.length>0&&candidate?.project!=="offsec-gym");
 if(!id)return <Empty title="Dataset unavailable" back="/datasets/"/>;
 if(data.error)return <Problem text={data.error}/>;
 if(!data.value)return <Loading/>;
 const d=data.value.rows[0];
 if(!d||data.value.count!==1)return <Empty title="Dataset unavailable" back="/datasets/"/>;
 const agentSafetyWorlds=d.project==="agentsafety-gym"&&d.id==="agentsafety-fixed-worlds-v1";
 return <><Heading title={d.title} description={d.id} eyebrow={labels[d.project]}/><ProjectNav project={d.project} selected="datasets"/>
 <Panel title="Dataset card"><Facts items={[["Documented population",d.population],
  [d.lineage?"Approved membership":"Linked task IDs",members.length],
  ["Visible task records",members.length?(visible.value?.count??(visible.error?"Unavailable":"Checking availability")):0],
  ["Qualification",d.qualification],["Split policy",d.split],["License",d.license??"See source usage terms"],
  ["Format",d.format],["Released snapshot",d.lineage?.snapshotId],["Source revision",d.lineage?.sourceCheckout],
  ["Source and methodology",<Provenance key="source" project={d.project} reference={d.source}/>]]}/>
  <div className="panel-body"><p>Use the source license and collection terms to determine permitted uses. Task qualification and training suitability are assessed separately.</p></div>
  <div className="panel-body related"><Link className="button" href={href("/quality/",{project:d.project,dataset:d.id})}>Dataset quality report <ArrowRight size={14}/></Link>
   {d.project!=="offsec-gym"&&d.lineage&&d.artifactIds?.some(isReviewerKitIndex)&&<Link className="button" href={href("/reviewer-kits/",{project:d.project,dataset:d.id})}>Open reviewer kit <ArrowRight size={14}/></Link>}
  </div></Panel>
 {agentSafetyWorlds&&<AgentSafetyDatasetWorlds/>}
 {d.project==="offsec-gym"&&d.id===rangeDefinitionsId?<RangeSamples/>:d.project==="offsec-gym"&&d.id===rangeMeasurementsId?<>
  <form className="filters" key={params.get("q")??""} onSubmit={e=>{e.preventDefault();change({q:String(new FormData(e.currentTarget).get("q")??"").trim()});}}>
   <label>Search measurements<input type="search" name="q" defaultValue={params.get("q")??""} placeholder="Study, condition or measurement" maxLength={80}/></label><button className="button">Search rows</button>
   {params.has("study")&&<button className="button" type="button" onClick={()=>change({study:null})}>Show all studies</button>}
  </form>
  <PublishedRangeMeasurements study={params.get("study")??undefined} query={params.get("q")??""} view="dataset"/>
 </>:<DatasetRows dataset={d} fallback={related.value?.rows[0]}/>}
 {d.project!=="offsec-gym"&&<DatasetComposition dataset={d} members={members}/>}
 {agentSafetyWorlds&&<Panel title="Synthetic inputs and task packages">
  <div className="panel-body">
   <p>Open the pinned agent-side files for each world, including visible fixtures, contracts, and service configuration.</p>
   <ul>{agentSafetyTasks.map(task=><li key={task.folder}>
    <a className="quiet-link" target="_blank" rel="noreferrer" href={repo(d.project)+"/tree/"+agentSafetyRevision+"/tasks/"+task.folder+"/environment"}>{task.title} environment files <ArrowRight size={14}/></a>
   </li>)}</ul>
  </div>
 </Panel>}
 <DocumentedDatasetScope dataset={d}/>
 {!!d.artifactIds?.length&&<ArtifactList project={d.project} ids={d.artifactIds}/>}
 <LocalReceipt kind="dataset" project={d.project} id={d.id}/>
 <ReviewReceipt lineage={d.lineage}/>
 <div><Link className="button" href={href("/samples/",{project:d.project})}>Explore project samples <ArrowRight size={14}/></Link></div></>;
}
function AgentSafetyDatasetWorlds(){
 const project="agentsafety-gym";
 return <Panel title="Evaluation worlds" aside={<Provenance project={project} reference={{path:"DATASET_CARD.md",start:1,end:16}}>Source dataset card</Provenance>}>
  <div className="table-wrap" tabIndex={0}>
   <table aria-label="AgentSafety-Gym evaluation worlds">
    <thead><tr><th scope="col">Task and world</th><th scope="col">Synthetic workload</th><th scope="col">Reference procedure</th></tr></thead>
    <tbody>{agentSafetyTasks.map(task=><tr key={task.world}>
     <th scope="row"><Link className="table-title" href={href("/environment/",{project,env:agentSafetyEnvironment(task.folder)})}>{task.title}</Link><code className="table-id">{task.world}</code></th>
     <td>{task.workload}</td><td>{task.procedure}</td>
    </tr>)}</tbody>
   </table>
  </div>
  <div className="panel-body">
   <p>Fixed seeds and frozen logical timestamps reproduce the four release worlds. Maintainer seed checks are outside that release population. Harbor isolates the agent environment from the independent verifier and its expectations.</p>
  </div>
 </Panel>;
}
const localDatasetFor:Record<string,string>={
 "policy-shift/policyshift-v1":"local-policy-v1",
 "policy-shift/policyshift-procedural-v2":"local-policy-v2",
 "rewardhack-gym/enterprise-preview-v2":"local-reward-enterprise",
 "synthetic-workspace-gym/swg-splits":"local-swg-prime",
};
