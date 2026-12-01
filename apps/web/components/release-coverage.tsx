"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {slugs,type RecordMap} from "@/lib/contracts";
import {readDatasetReferenceCoverage,readReplayCoverage,type ReferenceCoverage} from "@/lib/coverage-evidence";
import type {ResearchDataSource} from "@/lib/data";
import {href,reviewerCollectionPath} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {Empty,Heading,Loading,Panel,Problem} from "./common";

type ReferenceRead={value?:ReferenceCoverage;failed?:boolean};
type ProjectReferences={source:ResearchDataSource;project:RecordMap["project"]["slug"];replays?:ReferenceRead;reports?:ReferenceRead;kits?:ReferenceRead};

function CoverageCell({url,count,bounded,failed,publicOnly}:{
 url:string;count?:number;bounded?:boolean;failed?:boolean;publicOnly?:boolean;
}){
 if(publicOnly)return <td className="muted">—<span className="sr-only">Requires hosted reviewer access</span></td>;
 if(failed)return <td className="muted">Unavailable</td>;
 if(count===undefined)return <td className="muted">Checking…</td>;
 if(bounded)return <td><Link className="table-title" href={url}>{count?`At least ${count.toLocaleString()}`:"0 in inspected records"}</Link></td>;
 return <td>{count?<Link className="table-title" href={url}>{count.toLocaleString()}</Link>:0}</td>;
}

function ProjectCoverageRow({item}:{item:RecordMap["project"]}){
 const project=item.slug;
 const {source,access}=useResearch();
 const authorized=access==="authorized";
 const offsec=project==="offsec-gym";
 const definitions=useRecords("environment",{project,size:1});
 const aggregates=useRecords("study",{project,evidence:"Public aggregate",size:1});
 const tasks=useRecords("task",{project,size:1},authorized);
 const runs=useRecords("run",{project,size:1},authorized);
 const [references,setReferences]=useState<ProjectReferences>();
 const current=authorized&&references?.source===source&&references.project===project?references:undefined;
 useEffect(()=>{
  if(!source||!authorized||offsec)return;
  const abort=new AbortController();
  const update=(changes:Partial<Pick<ProjectReferences,"replays"|"reports"|"kits">>)=>{
   if(abort.signal.aborted)return;
   setReferences(previous=>({
    ...(previous?.source===source&&previous.project===project?previous:{source,project}),...changes,
   }));
  };
  void readReplayCoverage(source,project,abort.signal).then(
   value=>update({replays:{value}}),()=>update({replays:{failed:true}}),
  );
  void readDatasetReferenceCoverage(source,project,abort.signal).then(
   value=>update({reports:{value:value.reports},kits:{value:value.kits}}),
   ()=>update({reports:{failed:true},kits:{failed:true}}),
  );
  return ()=>abort.abort();
 },[source,authorized,offsec,project]);
 const renderReference=(read:ReferenceRead|undefined,path:string)=><CoverageCell url={href(path,{project})}
  count={offsec?0:read?.value?.count} bounded={read?.value?.bounded} failed={read?.failed} publicOnly={!authorized}/>;
 return <tr>
  <th scope="row"><Link className="table-title" href={`/projects/${project}/`}>{item.title}</Link>
   {offsec&&<small className="table-id">Range documentation and published cohorts</small>}
  </th>
  <CoverageCell url={href(`/projects/${project}/`,{tab:"environments"})} count={definitions.value?.count} failed={!!definitions.error}/>
  <CoverageCell url={href("/experiments/",{project,evidence:"Public aggregate"})} count={aggregates.value?.count} failed={!!aggregates.error}/>
  <CoverageCell url={href("/samples/",{project})} count={tasks.value?.count} failed={!!tasks.error} publicOnly={!authorized}/>
  <CoverageCell url={href("/runs/",{project})} count={runs.value?.count} failed={!!runs.error} publicOnly={!authorized}/>
  {renderReference(current?.replays,"/runs/")}
  {renderReference(current?.reports,"/quality/")}
  {renderReference(current?.kits,"/reviewer-kits/")}
 </tr>;
}

export function ReleaseCoverage(){
 const {access}=useResearch();
 const projects=useRecords("project",{size:4});
 const authorized=access==="authorized";
 const rows=slugs.flatMap(slug=>projects.value?.rows.filter(project=>project.slug===slug)??[]);
 return <>
  <Heading title="Reviewer collection coverage" eyebrow={authorized?"Hosted reviewer access":"Public catalog"}
   description={authorized?
    "See the documentation and the approved evidence available to your current reviewer session.":
    "Browse documented populations here. Hosted reviewer access supplies the published task, run and package counts."}
   aside={authorized?<Link className="button" href={reviewerCollectionPath}>Reviewer introduction</Link>:undefined}/>
  <Panel title="Coverage by project">
   {projects.error?<Problem text="Collection coverage could not be scoped to the active project list."/>:
    !projects.value?<Loading/>:rows.length?<div className="table-wrap" tabIndex={0} role="region" aria-label="Scrollable collection coverage">
     <table aria-label="Reviewer collection coverage">
      <thead><tr><th scope="col">Project</th><th scope="col">Documented definitions</th><th scope="col">Public aggregate studies</th>
       <th scope="col">Published tasks</th><th scope="col">Run summaries</th><th scope="col">Detailed replays</th>
       <th scope="col">QA reports</th><th scope="col">Sample kits</th></tr></thead>
      <tbody>{rows.map(project=><ProjectCoverageRow key={project.slug} item={project}/>)}</tbody>
     </table>
    </div>:<Empty title="No accessible projects" text="Coverage appears as projects become available to this collection."/>}
  </Panel>
  <Panel title="How to read the counts">
   <div className="panel-body">
    <p>Definitions and public aggregate studies describe the catalog. Published tasks and run summaries count records in the active reviewer collection. Detailed replays are runs with an eligible linked trace file. Reports and kits count linked file indexes that match their approved dataset. File integrity is checked when an item opens or downloads.</p>
    <p><strong>0</strong> means the collection has no evidence of that type. Partial counts identify an inventory that reached its inspection limit. <strong>Unavailable</strong> means a scoped read failed.</p>
   </div>
  </Panel>
 </>;
}
