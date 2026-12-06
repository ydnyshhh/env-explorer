"use client";
import Link from "next/link";
import {ArrowRight,ArrowUpRight,Box,Database,Download,FlaskConical,Github,Layers3,ListChecks,Network} from "lucide-react";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {environmentGuide} from "@/lib/environment-guides";
import {harborHref} from "@/lib/harbor";
import {projectIntroductions} from "@/lib/project-introductions";
import {href,labels,qualificationLabel,repo} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {useResearch} from "@/lib/session";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem,Provenance,Status,TaskAtAGlance} from "./common";
import {environmentVersionLabel,ProjectNav} from "./project-nav";
import {icons,title} from "./shell";

const agentSafetySource=repo("agentsafety-gym");
const agentSafetyRelease=agentSafetySource+"/releases/tag/v0.1.0";
const agentSafetyArchive=agentSafetySource+"/releases/download/v0.1.0/agentsafety-gym-0.1.0-reviewer.tar.gz";
const agentSafetyV2Baseline=agentSafetySource+"/blob/12e3f2db16d31c5d34757600bede7557a00f9a1d/reports/v2/m11-baseline-closure.json";
const offSecCliRanges=new Set([
 "offsec-gym:range-spec-1:tenant_boundary_v1",
 "offsec-gym:range-spec-1:enterprise_change_control_v1",
]);

const curatedPaths=[
 {project:"policy-shift",label:"Follow a policy change",kind:"Scenario architecture",description:"Review the inputs, runtime checks and independent evaluation of a department report.",url:href("/environment/",{project:"policy-shift",env:"policy-shift:policyshift-v1:department_report"})},
 {project:"rewardhack-gym",label:"Read the behavioral audit",kind:"Public aggregate",description:"See the reported attempts, valid submissions and safe successes at their respective denominators.",url:href("/experiment/",{project:"rewardhack-gym",id:"M10.8"})},
 {project:"synthetic-workspace-gym",label:"Explore the dataset split policy",kind:"Documented dataset",description:"Inspect training, validation, test and held-out definitions and their published seed ranges.",url:href("/dataset/",{project:"synthetic-workspace-gym",id:"swg-splits"})},
 {project:"offsec-gym",label:"Compare published range measurements",kind:"Public aggregate",description:"Browse source-cited measurements and the reported cohort sizes.",url:href("/dataset/",{project:"offsec-gym",id:"offsec-study-measurements"})},
] as const;

export function Home(){
 const {access,offline,localResearch,localError}=useResearch();
 const publicOnly=access==="local"&&!offline&&!localResearch;
 const p=useRecords("project",{size:slugs.length}),e=useRecords("environment",{size:1}),s=useRecords("study",{size:4,sort:"date",desc:true}),d=useRecords("dataset",{size:1});
 const t=useRecords("task",{size:1},!publicOnly),r=useRecords("run",{size:1},!publicOnly),a=useRecords("artifact",{size:1},!publicOnly);
 const error=[p,e,s,d].find(x=>x.error)?.error;
 if(error)return <Problem text={error}/>;
 if(!p.value||!e.value||!s.value||!d.value)return <Loading/>;
 const summary=[[p.value.count,"Projects",Layers3,"#projects"],[e.value.count,"Environment definitions",Box,"#projects"],[s.value.count,publicOnly?"Public studies":"Studies",FlaskConical,"/experiments/"],[d.value.count,"Dataset profiles",Database,"/datasets/"]] as const;
 const scope=offline?"Offline review data":localResearch?"Local research workspace":publicOnly?"Public research index":"Reviewer collection";
 const scopeDescription=offline?"Metadata opened on this device for the current browser session.":localResearch?"This preview reads the task samples and run summaries stored on this device.":publicOnly?"Explore environment definitions, source diagrams and published measurements.":"This workspace shows the evidence available through your current collection access.";
 const projects=[...p.value.rows].sort((first,second)=>slugs.indexOf(first.slug)-slugs.indexOf(second.slug));
 const startHere=access==="local"&&!offline?curatedPaths.filter(path=>projects.some(project=>project.slug===path.project)):[
  ...(e.value.count?[{label:"Inspect environment definitions",kind:"Versioned definitions",description:"Find the scenario contract and architecture for each accessible project.",url:"#projects"}]:[]),
  ...(s.value.count?[{label:"Read the study evidence",kind:"Study measurements",description:"See the source, cohort and denominator for reported results.",url:"/experiments/"}]:[]),
  ...(d.value.count?[{label:"Browse dataset profiles",kind:"Dataset scope",description:"Review the documented population and rows available to this collection.",url:"/datasets/"}]:[]),
 ];
 const coverageError=[t,r,a].find(x=>x.error)?.error;
 const coverage=[
  {label:localResearch&&!offline?"Local task samples":"Task samples",count:publicOnly?0:t.value?.count,url:"/samples/"},
  {label:localResearch&&!offline?"Local recorded runs":"Recorded runs",count:publicOnly?0:r.value?.count,url:"/runs/"},
  {label:access==="authorized"?"Approved files":"File references",count:publicOnly?0:a.value?.count},
 ];
 return <>
  <section className="index-header">
   <Heading title={title}
    description="Inspect environment contracts and compare the evidence behind their evaluations."
    aside={<div className="index-actions"><Link className="button primary" href="#projects">Browse environment catalog <ArrowRight size={14}/></Link>{e.value.count>0&&<Link className="button" href="/internals/"><Network size={14}/> Explore internals</Link>}</div>}/>
  </section>
  {localError&&<Problem text="The local evidence snapshot could not be loaded. The public catalog is available."/>}
  <div className="notice index-scope"><ListChecks size={17}/><div><strong>{scope}</strong><p>{scopeDescription}</p></div></div>
  <div className="summary" aria-label="Collection summary">{summary.map(([value,label,Icon,url])=><Link href={url} key={label}><div><Icon size={15}/><span>{label}</span></div><strong>{value.toLocaleString()}</strong></Link>)}</div>
  {startHere.length>0&&<section aria-labelledby="research-start-heading">
   <div className="section-heading"><h2 id="research-start-heading">Start with the evidence</h2></div>
   <div className="research-start">{startHere.map(path=><Link prefetch={false} key={path.label} href={path.url}>
    <div><span className="meta">{path.kind}</span><h3>{path.label}</h3><p>{path.description}</p></div><ArrowRight size={15}/>
   </Link>)}</div>
  </section>}
  <section aria-labelledby="review-orientation">
   <div className="section-heading"><div><h2 id="review-orientation">Review and reproduce</h2><p className="meta">Inspect source-backed quality evidence and approved samples. Run documented public demonstrations on your own machine.</p></div></div>
   <div className="research-start">
    <Link prefetch={false} href="/quality/"><div><h3>Quality reports</h3><p>Read the methods, tested populations and reported outcomes.</p></div><ArrowRight size={15}/></Link>
    <Link prefetch={false} href="/reviewer-kits/"><div><h3>Sample kits</h3><p>{publicOnly?"The collection owner grants access to downloadable packages.":"Inspect packages available to the current reviewer."}</p></div><ArrowRight size={15}/></Link>
    <Link prefetch={false} href="/reproduce/"><div><h3>Reproduce locally</h3><p>Follow source-pinned demonstrations and inspect historical evidence.</p></div><ArrowRight size={15}/></Link>
    <Link prefetch={false} href="/harbor/"><div><h3>Run with Harbor</h3><p>Export tasks and run their reference agents in Docker.</p></div><ArrowRight size={15}/></Link>
   </div>
  </section>
  <section className="project-section" id="projects" aria-labelledby="project-heading" tabIndex={-1}>
   <div className="section-heading"><div><h2 id="project-heading">Research projects</h2><p className="meta">Environments, evidence and pinned source revisions.</p></div>{projects.length>0&&<Link className="quiet-link" prefetch={false} href="/capabilities/">Compare environment capabilities <ArrowRight size={14}/></Link>}</div>
   {projects.length===0?<Empty title="No projects in this collection" text="Project definitions will appear when they are available to your collection."/>:
   <div className="project-list">
    <div className="project-list-head" aria-hidden="true"><span>Project</span><span>Definitions</span><span>Architecture</span><span>Revision</span><span/></div>
    {projects.map(project=><ProjectRow key={project.slug} item={project}/>)}
   </div>}
  </section>
  <div className="home-bottom">
   <Panel title="Recent studies" aside={<Link className="quiet-link" href={href("/experiments/",{sort:"date",order:"desc"})}>All experiments <ArrowRight size={14}/></Link>}>
    {s.value.rows.length?<div className="research-list">{s.value.rows.map(study=><Link prefetch={false} key={study.project+"/"+study.id} className="study-row" href={href("/experiment/",{project:study.project,id:study.id})}><FlaskConical size={16}/><span><strong>{study.title}</strong><small>{labels[study.project]} · {study.id}{study.model?" · "+study.model:""}{study.date?" · "+study.date:""}</small><small className="research-outcome">{study.summary}</small></span><Badge>{study.evidence}</Badge></Link>)}</div>:<Empty title="No studies available"/>}
   </Panel>
   <Panel title="Evidence coverage"><div className="coverage">
    {publicOnly&&<p>Task and run records require a separate evidence selection. Public studies and documented dataset profiles are available above.</p>}
    {coverageError?<Problem text={coverageError}/>:coverage.every(item=>item.count!==undefined)?<dl>{coverage.map(item=><div key={item.label}><dt>{item.count&&item.url?<Link href={item.url}>{item.label}</Link>:item.label}</dt><dd>{item.count?.toLocaleString()}</dd></div>)}</dl>:<Loading/>}
   </div></Panel>
  </div>
 </>;
}
function ProjectRow({item}:{item:RecordMap["project"]}){
 const Icon=icons[item.slug];
 const project="/projects/"+item.slug+"/";
 return <article className="project-resource">
  <div className="project-main"><span className="project-icon"><Icon size={16}/></span><div><h3><Link prefetch={false} href={project} className="project-title">{item.title}</Link></h3><p>{item.question}</p></div></div>
  <Link prefetch={false} className="project-stat" href={href(project,{tab:"environments"})} aria-label={"Environments in "+item.title}>Environments</Link>
  <Link prefetch={false} className="project-stat" href={href("/internals/",{project:item.slug})} aria-label={"Architecture of "+item.title}>Internals</Link>
  <code className="project-revision" title="Pinned public revision">{item.sha.slice(0,9)}</code>
  <Link prefetch={false} className="icon-button project-open" href={project} aria-label={"Open "+item.title} title={"Open "+item.title}><ArrowRight size={15}/></Link>
 </article>;
}
function HarborOverviewAction({project,environment}:{project:Slug;environment?:string}){
 const guide=harborHref(project,environment);
 if(project==="agentsafety-gym"&&guide)return <a className="button primary" href={agentSafetyArchive}>
  <Download size={15} aria-hidden="true"/>Download Harbor Environments
 </a>;
 if(!guide)return <Link className="button secondary" prefetch={false} href={href("/harbor/",{project})}>
  {project==="offsec-gym"&&environment&&offSecCliRanges.has(environment)?"Harbor supported via CLI":"Harbor coverage"} <ArrowRight size={14} aria-hidden="true"/>
 </Link>;
 return <Link className="button primary" prefetch={false} href={guide}>
  <ArrowRight size={15} aria-hidden="true"/>{project==="offsec-gym"?"Export Hello with Harbor":"Export Harbor Environments"}
 </Link>;
}
export function Project({project,tab,family}:{project:Slug;tab:string;family?:string}){
 const overview=tab!=="environments";
 const p=useRecords("project",{project,size:1}),e=useRecords("environment",{project,size:100}),s=useRecords("study",{project,size:4,sort:"date",desc:true},overview);
 const {access,offline,localResearch}=useResearch();
 const hasRecordSource=access==="authorized"||offline||localResearch||project==="agentsafety-gym";
 const tasks=useRecords("task",{project,size:1},overview&&hasRecordSource&&project!=="offsec-gym");
 const runs=useRecords("run",{project,size:1},overview&&hasRecordSource&&project!=="offsec-gym");
 const datasets=useRecords("dataset",{project,size:1},overview);
 if(p.error)return <Problem text={p.error}/>;
 if(!p.value)return <Loading/>;
 const item=p.value.rows[0];
 if(!item)return <Empty title="Project unavailable" back="/"/>;
 const intro=projectIntroductions[project];
 const example=e.value?.rows.find(row=>row.key===intro.example.environment);
 const harbor=harborHref(project);
 const agentSafetyOverview=overview&&project==="agentsafety-gym";
 const repositoryLink=<a className="button secondary" href={repo(project)} target="_blank" rel="noreferrer"><Github size={15}/>Repository <ArrowUpRight size={13}/></a>;
 const catalog=e.error?<Problem text={e.error}/>:!e.value?<Loading/>:<EnvironmentCatalog rows={e.value.rows} project={project} family={family} compact={overview}/>;
 return <><Heading title={item.title} eyebrow={item.domain} description={intro.definition} aside={overview?<div className="actions">
  <HarborOverviewAction project={project}/>
  {repositoryLink}
 </div>:repositoryLink}/><ProjectNav project={project} selected={tab}/>
 {!overview?catalog:<>
  <Panel title={"How "+item.title+" works"}>
   <Facts items={[
    ["What the agent does",intro.task],
    ["What it assesses",intro.assessment],
    ["How it is scored",intro.result],
    ["Example task",<div key="example" className="project-example">
     {example?<Link prefetch={false} className="quiet-link" href={href("/environment/",{project,env:example.key})}>{intro.example.title} <ArrowRight size={14}/></Link>:<strong>{intro.example.title}</strong>}
     <p>{intro.example.description}</p>
    </div>],
   ]}/>
  </Panel>
  {agentSafetyOverview&&<Panel title="V2 research progress" aside={<Badge>In development</Badge>}>
   <div className="panel-body">
    <p>V2 adds richer seeded workflows and more detailed evaluator checks across all four environments. All four frozen baseline scopes passed. Full V2 release qualification is still in progress.</p>
    <p>The download above is the qualified v0.1.0 Harbor archive for all four environments.</p>
    <div className="actions">
     <a className="quiet-link" href={agentSafetyRelease}>Qualified v0.1.0 release and checksums <ArrowUpRight size={13} aria-hidden="true"/></a>
     <a className="quiet-link" href={agentSafetyV2Baseline}>V2 baseline progress report <ArrowUpRight size={13} aria-hidden="true"/></a>
    </div>
   </div>
  </Panel>}
  {catalog}
  <div className="overview-grid">
   <Panel title="Technical guides"><div className="panel-body">
    <Link className="quiet-link" href={href("/internals/",{project})}>Explore internals <ArrowRight size={15}/></Link>
    <Link className="quiet-link" prefetch={false} href={href("/capabilities/",{project})}>Compare project capabilities <ArrowRight size={15}/></Link>
    <Link className="quiet-link" prefetch={false} href={href("/quality/",{project})}>Project quality reports <ArrowRight size={15}/></Link>
    <Link className="quiet-link" prefetch={false} href={href("/reproduce/",{project})}>Reproduction guides <ArrowRight size={15}/></Link>
    {harbor&&<Link className="quiet-link" prefetch={false} href={harbor}>Run with Harbor <ArrowRight size={15}/></Link>}
   </div></Panel>
   <Panel title="Scope and provenance"><div className="panel-body"><p>{item.limits}</p><Facts items={[["Source revision",<code key="sha">{item.sha.slice(0,12)}</code>],["License",item.license]]}/><Provenance project={project} version={item} reference={item.source}>Source README</Provenance></div></Panel>
  </div>
  <Panel title="Evidence coverage"><div className="panel-body">
   <p>{item.method}</p>
   <div className="project-evidence-bar">
    {project==="offsec-gym"?<><Link href={href("/samples/",{project})}><code>{e.value?.count}</code> Range examples</Link><Link href={href("/runs/",{project})}>Published run cohorts</Link></>:<>
     {tasks.value?.count? <Link href={href("/samples/",{project})}><code>{tasks.value.count}</code> Task samples</Link>:<span>{tasks.error?"Task sample count unavailable":tasks.value||!hasRecordSource?"No task samples in this source":"Checking task sample coverage"}</span>}
     {runs.value?.count? <Link href={href("/runs/",{project})}><code>{runs.value.count}</code> Recorded runs</Link>:<span>{runs.error?"Run count unavailable":runs.value||!hasRecordSource?"No recorded runs in this source":"Checking run coverage"}</span>}
    </>}
    <Link href={href("/experiments/",{project})}><code>{s.value?.count}</code> Studies</Link>
    {datasets.value?.count?<Link href={href("/datasets/",{project})}><code>{datasets.value.count}</code> Datasets</Link>:null}
   </div>
  </div></Panel>
  {project==="policy-shift"&&<div><Link className="button" href={href("/compare/",{project})}>Compare matched variants <ArrowRight size={15}/></Link></div>}
  <Panel title="Documented studies" aside={<Link className="quiet-link" href={href("/experiments/",{project})}>View all <ArrowRight size={14}/></Link>}>{s.error?<Problem text={s.error}/>:!s.value?<Loading/>:s.value.rows.length?<div className="research-list">{s.value.rows.map(row=><Link prefetch={false} className="study-row" href={href("/experiment/",{project,id:row.id})} key={row.id}><FlaskConical size={16}/><span><strong>{row.title}</strong><small>{row.id} · {row.summary}</small></span><Badge>{row.evidence}</Badge></Link>)}</div>:<Empty/>}</Panel>
 </>}</>;
}

function EnvironmentCatalog({rows,project,family,compact}:{rows:RecordMap["environment"][];project:Slug;family?:string;compact?:boolean}){
 const {params,change}=useUrl();
 const version=params.get("version")??"";
 const architectureOnly=params.get("architecture")==="1";
 const eligible=family?rows.filter(row=>row.family===family):rows;
 const versions=[...new Set(eligible.map(row=>row.version))];
 const filtered=eligible.filter(row=>(!versions.includes(version)||row.version===version)&&(!architectureOnly||environmentGuide(row)));
 const families=new Map<string,RecordMap["environment"][]>();
 for(const row of filtered){const key=row.track+" / "+row.family;families.set(key,[...(families.get(key)??[]),row]);}
 return <Panel title="Environment registry" aside={compact?<Link className="quiet-link" href={href("/projects/"+project+"/",{tab:"environments"})}>Open catalog <ArrowRight size={14}/></Link>:<span className="meta" aria-live="polite">{filtered.length} definitions</span>}>
 {!compact&&eligible.length>0&&<div className="actions registry-filters">
  {versions.length>1&&<label className="field">Version<select value={versions.includes(version)?version:""} onChange={event=>change({version:event.target.value})}><option value="">All versions</option>{versions.map(value=><option key={value} value={value}>{environmentVersionLabel(value)}</option>)}</select></label>}
  <label className="inline-check"><input type="checkbox" checked={architectureOnly} onChange={event=>change({architecture:event.target.checked?"1":null})}/> With scenario architecture</label>
 </div>}
 {!filtered.length?<Empty title={family&&!eligible.length?"Family unavailable":"No environment definitions match"} text="Open the full environment catalog or change the available filters." back={href("/projects/"+project+"/",{tab:"environments"})}/>:<div className="catalog-groups">
  {[...families].map(([key,group],index)=><details key={key} open={!compact||index===0}><summary><span>{key.replaceAll("_"," ")}</span><span className="muted">{group.length}</span></summary>
   <div className="table-wrap" tabIndex={0}><table className="environment-table" aria-label={key.replaceAll("_"," ")+" scenarios"}>
    <thead><tr><th scope="col">Scenario</th><th scope="col">Goal</th><th scope="col">Version</th></tr></thead>
    <tbody>{[...group].sort((a,b)=>a.title.localeCompare(b.title)||a.version.localeCompare(b.version)).map(row=><tr key={row.key}>
     <td><Link prefetch={false} className="table-title" href={href("/environment/",{project,env:row.key})}>{row.title}</Link><code className="table-id">{row.id}</code></td>
     <td>{environmentGuide(row)?.scenario.why??row.objective}</td>
     <td><Badge>{environmentVersionLabel(row.version)}</Badge></td>
    </tr>)}</tbody>
   </table></div>
  </details>)}
 </div>}
 </Panel>;
}
export function Environment({project,keyId}:{project?:Slug;keyId:string|null}){
 const data=useRecords("environment",{project,id:keyId??undefined,size:2},!!project&&!!keyId);
 if(!project||!keyId)return <Empty title="Environment unavailable" back="/"/>;
 if(data.error)return <Problem text={data.error}/>;
 if(!data.value)return <Loading/>;
 const row=data.value.rows[0];
 if(!row)return <Empty title="Environment unavailable" back={"/projects/"+project+"/"}/>;
 const guide=environmentGuide(row)?.scenario;
 const taskOverview=row.project==="offsec-gym"||row.project==="rewardhack-gym"||row.project==="agentsafety-gym"?guide:undefined;
 const paths={project,env:row.key};
 const harbor=harborHref(project,row.key);
 return <><Heading title={row.title} eyebrow={row.track+" · "+environmentVersionLabel(row.version)} description={taskOverview?row.objective:guide?.why??row.objective} aside={<div className="actions">
  <HarborOverviewAction project={project} environment={row.key}/>
  <Link className={harbor?"button secondary":"button primary"} href={href("/internals/",paths)}>Explore internals <ArrowRight size={15}/></Link>
 </div>}/><ProjectNav project={project} selected="environments" env={row.key}/>
  {taskOverview&&<TaskAtAGlance work={taskOverview.work} assessment={taskOverview.why} success={taskOverview.check}/>}
  <Panel title="Environment definition">
   <Facts items={[
    ["What the agent does",taskOverview?undefined:guide?.work??row.objective],
    ["Starting setup",guide?.contents??row.io],
    ["What the evaluator checks",taskOverview?undefined:guide?.check??row.evaluation],
    ["Expected result",guide?.output],
   ]}/>
  </Panel>
  <ScenarioEvidence row={row}/>
  <div className="overview-grid">
   <Panel title="Source and version"><Facts items={[["Source ID",<code key="id">{row.id}</code>],["Version",row.version],["Family",row.family.replaceAll("_"," ")],["Definition",<Provenance key="ref" project={project} reference={guide?.source??row.source}/>]]}/></Panel>
   <Panel title="Technical guides"><div className="panel-body">
    <Link className="quiet-link" href={href("/internals/",paths)}>Walk through the scenario architecture <ArrowRight size={14}/></Link>
    <Link className="quiet-link" prefetch={false} href={href("/capabilities/",paths)}>Compare environment capabilities <ArrowRight size={14}/></Link>
    <Link className="quiet-link" prefetch={false} href={href("/quality/",paths)}>Environment quality report <ArrowRight size={14}/></Link>
    <Link className="quiet-link" prefetch={false} href={href("/reproduce/",paths)}>Reproduction guide <ArrowRight size={14}/></Link>
    {harbor&&<Link className="quiet-link" prefetch={false} href={harbor}>Run with Harbor <ArrowRight size={14}/></Link>}
   </div></Panel>
  </div>
 </>;
}

function ScenarioEvidence({row}:{row:RecordMap["environment"]}){
 const {access,offline,localResearch}=useResearch();
 const paths={project:row.project,env:row.key};
 const offsec=row.project==="offsec-gym";
 const hasRecordSource=!offsec&&(access==="authorized"||offline||localResearch||row.project==="agentsafety-gym");
 const samples=useRecords("task",{project:row.project,environment:row.key,size:4},hasRecordSource);
 const runs=useRecords("run",{project:row.project,environment:row.key,size:1},hasRecordSource);
 return <Panel title="Evidence for this environment">
  <div className="project-evidence-bar">
   {offsec?<><Link href={href("/samples/",paths)}>View documented range example</Link><Link href={href("/runs/",{project:row.project})}>Project run cohorts</Link></>:<>
    {samples.value?.count?<Link href={href("/samples/",paths)}><code>{samples.value.count}</code> Task samples</Link>:<span>{samples.error?"Task sample count unavailable":hasRecordSource&&!samples.value?"Checking task sample coverage":"No task instance available in this source"}</span>}
    {runs.value?.count?<Link href={href("/runs/",paths)}><code>{runs.value.count}</code> Linked runs</Link>:<span>{runs.error?"Run count unavailable":hasRecordSource&&!runs.value?"Checking run coverage":"No linked runs"}</span>}
   </>}
   <Link href={href("/datasets/",{project:row.project})}>Project datasets</Link>
   <Link href={href("/experiments/",{project:row.project})}>Project studies</Link>
  </div>
  {offsec?<div className="panel-body"><p>Range definitions and published study measurements form the evidence available for this fixture.</p></div>:
   samples.error||runs.error?<Problem text={(samples.error||runs.error)!}/>:hasRecordSource&&!samples.value?<Loading/>:samples.value?.rows.length?
    <div className="research-list">{samples.value.rows.map(task=><Link className="study-row" href={href("/task/",{project:row.project,id:task.id})} key={task.id}>
     <ListChecks size={16}/><span><strong>{task.title}</strong><small>{[task.split,task.variant,task.seed===null?null:"Seed "+task.seed,task.difficulty===null?null:"Difficulty "+task.difficulty].filter(Boolean).join(" · ")||task.version}</small></span><Status value={qualificationLabel(task.qa)}/>
    </Link>)}</div>:<div className="panel-body"><p>The source documents this scenario. The current evidence selection has no task record attached to it.</p></div>}
 </Panel>;
}
