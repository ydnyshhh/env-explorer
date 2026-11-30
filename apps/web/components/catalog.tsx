"use client";
import Link from "next/link";
import {Activity,ArrowRight,ArrowUpRight,Box,Database,FlaskConical,Github,Layers3,ListChecks,Play} from "lucide-react";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {environmentGuide} from "@/lib/environment-guides";
import {href,labels,repo,reviewerCollectionTitle} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {useResearch} from "@/lib/session";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem,Provenance,Status} from "./common";
import {icons,title} from "./shell";

function coverageLine(count:number,label:string){return <span key={label}><strong>{count}</strong> {label}</span>;}
export function Home({share=false}:{share?:boolean}){
 const {localResearch,localError}=useResearch();
 const p=useRecords("project",{size:4}), e=useRecords("environment",{size:100}), s=useRecords("study",{size:100}),t=useRecords("task",{size:1}),r=useRecords("run",{size:1}),d=useRecords("dataset",{size:100}),a=useRecords("artifact",{size:1});
 const error=[p,e,s,t,r,d,a].find(x=>x.error)?.error;
 if(error)return <Problem text={error}/>;
 if(!p.value||!e.value||!s.value||!t.value||!r.value||!d.value||!a.value)return <Loading/>;
 const summary=[[p.value.count,"Projects",Layers3,"#projects"],[e.value.count,"Environments",Box,"#projects"],[t.value.count,localResearch?"Task samples":"Approved task samples",ListChecks,"/samples/"],[r.value.count,"Recorded runs",Play,"/runs/"],[d.value.count,"Dataset profiles",Database,"/datasets/"]] as const;
 const studies=[...s.value.rows].sort((a,b)=>(b.date??"").localeCompare(a.date??"")||a.project.localeCompare(b.project)||a.id.localeCompare(b.id));
 return <>
  <section className="index-header">
   <Heading title={share?reviewerCollectionTitle:title}
    description="Inspect environment internals, task inputs, recorded executions and evaluation results."
    aside={<div className="index-actions"><Link className="button" href="/runs/"><Activity size={14}/> Browse runs</Link><Link className="button primary" href="/samples/">Explore task samples <ArrowRight size={14}/></Link></div>}/>
  </section>
  {localError&&<Problem text="The local evidence snapshot could not be loaded. The public catalog is available."/>}
  <div className="summary" aria-label="Collection summary">{summary.map(([value,label,Icon,url])=><Link href={url} key={label}><div><Icon size={15}/><span>{label}</span></div><strong>{value.toLocaleString()}</strong></Link>)}</div>
  <section className="project-section" id="projects" aria-labelledby="project-heading">
   <div className="section-heading"><div><h2 id="project-heading">Research projects</h2><p className="meta">Environments, evidence and pinned source revisions.</p></div><Link className="quiet-link" href="/methodology/">Data methodology <ArrowRight size={14}/></Link></div>
   {p.value.rows.length===0?<Empty title="No approved projects" text="Project entries appear after publication to this collection."/>:
   <div className="project-list">
    <div className="project-list-head" aria-hidden="true"><span>Project</span><span>Environments</span><span>Samples</span><span>Runs</span><span>Revision</span><span/></div>
    {[...p.value.rows].sort((a,b)=>slugs.indexOf(a.slug)-slugs.indexOf(b.slug)).map(project=><ProjectRow key={project.slug} item={project} envs={e.value!.rows.filter(x=>x.project===project.slug).length}/>)}
   </div>}
  </section>
  <div className="home-bottom">
   <Panel title="Recent research" aside={<Link className="quiet-link" href={href("/experiments/",{sort:"date",order:"desc"})}>All experiments <ArrowRight size={14}/></Link>}>
    {studies.length?<div className="research-list">{studies.slice(0,4).map(s=><Link key={s.project+s.id} className="study-row" href={href("/experiment/",{project:s.project,id:s.id})}><FlaskConical size={16}/><span><strong>{s.title}</strong><small>{labels[s.project]} · {s.id}{s.model?" · "+s.model:""}{s.date?" · "+s.date:""}</small><small className="research-outcome">{s.summary}</small></span><Badge>{s.evidence}</Badge></Link>)}</div>:<Empty title="No studies available"/>}
   </Panel>
   <Panel title="Evidence sources"><div className="coverage"><p>{localResearch?"Local records are served from this machine. Study reports retain their pinned public citations.":"Evidence visible in this collection."}</p><div>{coverageLine(studies.filter(s=>s.metrics.length>0).length,"studies with measurements")}{coverageLine(a.value.count,"approved downloads")}</div></div></Panel>
  </div>
 </>;
}
function ProjectRow({item,envs}:{item:RecordMap["project"];envs:number}){
 const task=useRecords("task",{project:item.slug,size:1});
 const run=useRecords("run",{project:item.slug,size:1});
 const Icon=icons[item.slug];
 const ranges=item.slug==="offsec-gym";
 return <article className="project-resource">
  <div className="project-main"><span className="project-icon"><Icon size={16}/></span><div><h3><Link href={"/projects/"+item.slug+"/"} className="project-title">{item.title}</Link></h3><p>{item.question}</p></div></div>
  <Link className="project-stat" href={href("/projects/"+item.slug+"/",{tab:"environments"})} aria-label={envs+" environments in "+item.title}><code>{envs}</code><small>Environments</small></Link>
  <Link className="project-stat" href={href("/samples/",{project:item.slug})} aria-label={ranges?envs+" range examples in "+item.title:(task.value?.count??0)+" samples in "+item.title}><code>{ranges?envs:task.value?.count??"—"}</code><small>{ranges?"Examples":"Samples"}</small></Link>
  <Link className="project-stat" href={href("/runs/",{project:item.slug})} aria-label={ranges?"Published run cohorts in "+item.title:(run.value?.count??0)+" runs in "+item.title}><code>{ranges?"Cohorts":run.value?.count??"—"}</code><small>{ranges?"Run evidence":"Runs"}</small></Link>
  <code className="project-revision" title="Pinned public revision">{item.sha.slice(0,9)}</code>
  <Link className="icon-button project-open" href={"/projects/"+item.slug+"/"} aria-label={"Open "+item.title} title={"Open "+item.title}><ArrowRight size={15}/></Link>
 </article>;
}

export const tabs=[["overview","Overview"],["environments","Environments"],["samples","Samples"],["runs","Runs"],["internals","Internals"],["experiments","Experiments"],["datasets","Datasets"]] as const;
export function ProjectNav({project,selected}:{project:Slug;selected:string}){
 return <nav className="tabs" aria-label="Project sections">{tabs.map(([id,label])=><Link aria-current={selected===id?"page":undefined} key={id} href={id==="overview"||id==="environments"?href("/projects/"+project+"/",{tab:id==="overview"?null:id}):href("/"+id+"/",{project})}>{label}</Link>)}</nav>;
}
export function Project({project,tab,family}:{project:Slug;tab:string;family?:string}){
 const p=useRecords("project",{project,size:1}),e=useRecords("environment",{project,size:100}),s=useRecords("study",{project,size:100});
 const tasks=useRecords("task",{project,size:1}),runs=useRecords("run",{project,size:1}),datasets=useRecords("dataset",{project,size:1});
 if(p.error||e.error||s.error)return <Problem text={(p.error||e.error||s.error)!}/>;
 if(!p.value||!e.value||!s.value)return <Loading/>;
 const item=p.value.rows[0];
 if(!item)return <Empty title="Project unavailable" back="/"/>;
 const Icon=icons[project];
 return <><Heading title={item.title} eyebrow={item.domain} description={item.question} aside={<a className="button secondary" href={repo(project)} target="_blank" rel="noreferrer"><Github size={15}/>Repository <ArrowUpRight size={13}/></a>}/><ProjectNav project={project} selected={tab}/>
 {tab==="environments"?<EnvironmentCatalog rows={e.value.rows} project={project} family={family}/>:<>
  <div className="project-evidence-bar"><Link href={href("/samples/",{project})}><code>{project==="offsec-gym"?e.value.count:tasks.value?.count??"—"}</code> {project==="offsec-gym"?"Range examples":"Task samples"}</Link><Link href={href("/runs/",{project})}>{project==="offsec-gym"?"Published run cohorts":<><code>{runs.value?.count??"—"}</code> Recorded runs</>}</Link><Link href={href("/experiments/",{project})}><code>{s.value.count}</code> Studies</Link><Link href={href("/datasets/",{project})}><code>{datasets.value?.count??"—"}</code> Datasets</Link><Link href={href("/internals/",{project})}>Inspect internals <ArrowRight size={14}/></Link></div>
  <div className="overview-grid"><Panel title="Research methodology"><div className="panel-body"><span className="project-icon"><Icon size={20}/></span><p>{item.method}</p><Link className="quiet-link" href={href("/internals/",{project})}>Explore internals <ArrowRight size={15}/></Link></div></Panel><Panel title="Scope and provenance"><div className="panel-body"><p>{item.limits}</p><Facts items={[["Source revision",<code key="sha">{item.sha.slice(0,12)}</code>],["License",item.license]]}/><Provenance project={project} version={item} reference={item.source}>Source README</Provenance></div></Panel></div>
  <EnvironmentCatalog rows={e.value.rows} project={project} compact/>
  {project==="policy-shift"&&<div><Link className="button" href={href("/compare/",{project})}>Compare matched variants <ArrowRight size={15}/></Link></div>}
  <Panel title="Documented studies" aside={<Link className="quiet-link" href={href("/experiments/",{project})}>View all <ArrowRight size={14}/></Link>}>{s.value.rows.length?<div className="research-list">{s.value.rows.slice(0,4).map(row=><Link className="study-row" href={href("/experiment/",{project,id:row.id})} key={row.id}><FlaskConical size={16}/><span><strong>{row.title}</strong><small>{row.id} · {row.summary}</small></span><Badge>{row.evidence}</Badge></Link>)}</div>:<Empty/>}</Panel>
 </>}</>;
}
function EnvironmentCatalog({rows,project,family,compact}:{rows:RecordMap["environment"][];project:Slug;family?:string;compact?:boolean}){
 const families=new Map<string,RecordMap["environment"][]>();
 for(const row of rows){const key=row.track+" / "+row.family;families.set(key,[...(families.get(key)??[]),row]);}
 return <Panel title="Environment registry" aside={compact?<Link className="quiet-link" href={href("/projects/"+project+"/",{tab:"environments"})}>Open catalog <ArrowRight size={14}/></Link>:<span className="meta">{rows.filter(x=>!family||x.family===family).length} entries</span>}>
 {rows.length===0?<Empty title="No environment entries"/>:<div className="catalog-groups">{[...families].filter(([,group])=>!family||group[0].family===family).map(([key,group])=><details key={key} open={!compact||undefined}><summary><span>{key.replaceAll("_"," ")}</span><span className="muted">{group.length}</span></summary><div className="catalog-list">{group.map(row=><Link key={row.key} href={href("/environment/",{project,env:row.key})}><span><strong>{row.title}</strong><code>{row.id}</code></span><p>{environmentGuide(row)?.scenario.why??row.objective}</p><Badge>{row.version}</Badge><ArrowRight size={15}/></Link>)}</div></details>)}{family&&!rows.some(row=>row.family===family)&&<Empty title="Family unavailable"/>}</div>}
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
 const paths={project,env:row.key};
 return <><Heading title={row.title} eyebrow={row.track+" · "+row.version} description={guide?.why??row.objective} aside={<Link className="button primary" href={href("/internals/",paths)}>Explore internals <ArrowRight size={15}/></Link>}/><ProjectNav project={project} selected="environments"/>
  <div className="overview-grid">
   <Panel title="Environment definition"><Facts items={[["Goal",row.objective],["Source ID",<code key="id">{row.id}</code>],["Version",row.version],["Family",row.family.replaceAll("_"," ")],["Definition",<Provenance key="ref" project={project} reference={guide?.source??row.source}/>]]}/></Panel>
   <Panel title="Inputs and outputs"><div className="panel-body scenario-copy"><div><h3>{project==="offsec-gym"?"Synthetic fixture":"What it contains"}</h3><p>{guide?.contents??row.io}</p></div><div><h3>Expected output</h3><p>{guide?.output??row.io}</p></div></div></Panel>
  </div>
  <div className="overview-grid">
   <Panel title="How it works"><div className="panel-body scenario-copy"><p>{guide?.work??row.io}</p><Link className="quiet-link" href={href("/internals/",paths)}>Walk through the scenario architecture <ArrowRight size={14}/></Link></div></Panel>
   <Panel title="How it is evaluated"><div className="panel-body scenario-copy"><p>{guide?.check??row.evaluation}</p>{guide&&<p className="muted">{row.evaluation}</p>}</div></Panel>
  </div>
  <ScenarioEvidence row={row}/>
 </>;
}

function ScenarioEvidence({row}:{row:RecordMap["environment"]}){
 const paths={project:row.project,env:row.key};
 const offsec=row.project==="offsec-gym";
 const samples=useRecords("task",{project:row.project,environment:row.key,size:4},!offsec);
 const runs=useRecords("run",{project:row.project,environment:row.key,size:1},!offsec);
 return <Panel title="Evidence for this environment">
  <div className="project-evidence-bar">
   <Link href={href("/samples/",paths)}>{offsec?"View documented range example":<><code>{samples.value?.count??"—"}</code> Task samples</>}</Link>
   <Link href={href("/runs/",offsec?{project:row.project}:paths)}>{offsec?"Project run cohorts":<><code>{runs.value?.count??"—"}</code> Linked recorded runs</>}</Link>
   <Link href={href("/datasets/",{project:row.project})}>Project datasets</Link>
   <Link href={href("/experiments/",{project:row.project})}>Project studies</Link>
  </div>
  {offsec?<div className="panel-body"><p>Range definitions and published study measurements form the evidence available for this fixture.</p></div>:
   samples.error||runs.error?<Problem text={(samples.error||runs.error)!}/>:!samples.value?<Loading/>:samples.value.rows.length?
    <div className="research-list">{samples.value.rows.map(task=><Link className="study-row" href={href("/task/",{project:row.project,id:task.id})} key={task.id}>
     <ListChecks size={16}/><span><strong>{task.title}</strong><small>{[task.split,task.variant,task.seed===null?null:"Seed "+task.seed,task.difficulty===null?null:"Difficulty "+task.difficulty].filter(Boolean).join(" · ")||task.version}</small></span><Status value={task.qa}/>
    </Link>)}</div>:<div className="panel-body"><p>The source documents this scenario. The current evidence selection has no task record attached to it.</p></div>}
 </Panel>;
}
