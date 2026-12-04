"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import type {RecordMap} from "@/lib/contracts";
import {
 activeReproductionGuides,guideEnvironmentKey,guideMatchesEnvironment,reproductionCommand,reproductionVerification,
 type ReproductionGuide,type ReproductionProject,type ReproductionStep,type ReproductionVerification,
} from "@/lib/reproduction";
import {asSlug,href,labels,repo,sourceHref} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem} from "./common";
import {environmentVersionLabel} from "./project-nav";
import {TechnicalBlock} from "./technical";
import styles from "./reproduction-guides.module.css";

type Project=RecordMap["project"];

export function ReproductionGuides(){
 const {params,change}=useUrl();
 const requestedProject=params.get("project");
 const requestedEnvironment=params.get("env");
 const requestedGuide=params.get("guide");
 const projectSlug=asSlug(requestedProject);
 const validEnvironment=guideEnvironmentKey.safeParse(requestedEnvironment);
 const projects=useRecords("project",{size:8,sort:"title"});
 const project=projects.value?.rows.find(row=>row.slug===projectSlug);
 const environments=useRecords("environment",{project:project?.slug,size:64,sort:"title"},!!project);
 const environmentCheck=useRecords("environment",{
  project:project?.slug,id:validEnvironment.data,size:2,
 },!!project&&validEnvironment.success);
 const scoped=environmentCheck.value?.count===1?environmentCheck.value.rows[0]:undefined;
 const environment=scoped?.project===project?.slug&&scoped?.key===requestedEnvironment?scoped:undefined;
 const [attestation,setAttestation]=useState<{project:Project;audited:ReproductionProject|undefined}>();

 useEffect(()=>{
  if(!project)return;
  let active=true;
  void activeReproductionGuides(project).then(audited=>{
   if(active)setAttestation({project,audited});
  });
  return ()=>{active=false;};
 },[project]);

 const attested=attestation?.project===project?attestation:undefined;
 const audited=attested?.audited;
 const guides=audited?.guides.filter(entry=>!environment||guideMatchesEnvironment(entry,environment,audited.project))??[];
 const selected=requestedGuide?guides.find(entry=>entry.id===requestedGuide):guides[0];
 const message=projects.error||environments.error||environmentCheck.error;
 let body;
 if(message){
  body=<Problem text="Unable to load the current reproduction scope." />;
 }else if(!projects.value){
  body=<Loading/>;
 }else if((requestedProject&&!project)||(!project&&(requestedEnvironment||requestedGuide))){
  body=<Empty title="Reproduction scope unavailable" text="Choose a project accessible to your current source." />;
 }else if(!project){
  body=<Panel title="Choose a project"><div className="panel-body">
   {projects.value.rows.length?<ul className={styles.linkList}>{projects.value.rows.map(row=>
    <li key={row.slug}><Link className="quiet-link" href={href("/reproduce/",{project:row.slug})}>{labels[row.slug]}</Link></li>)}</ul>
    :<Empty title="No projects available" text="Reproduction guides are scoped to projects accessible to this source." />}
  </div></Panel>;
 }else if(requestedEnvironment&&(!validEnvironment.success||environmentCheck.value&&!environment)){
  body=<Empty title="Reproduction scope unavailable" text="The requested environment is unavailable to your current source." />;
 }else if((requestedEnvironment&&!environmentCheck.value)||!attested){
  body=<Loading/>;
 }else if(!audited){
  body=<Panel title="Reproduction guide needs re-audit"><div className="panel-body">
   <p>The active source revision could not be matched to the audited guide.</p>
   <a className="quiet-link" href={repo(project.slug)} target="_blank" rel="noreferrer">View the public source repository</a>
  </div></Panel>;
 }else if(!selected){
  body=<Panel title="No audited guide for this selection" aside={<Badge>Not available / restricted</Badge>}><div className="panel-body">
   <p>Select another guide or open the project-level guide list.</p>
   <Link className="quiet-link" href={href("/reproduce/",{project:project.slug})}>View project guides</Link>
  </div></Panel>;
 }else{
  body=<GuideDetails project={project} audited={audited} guide={selected} environment={environment}/>;
 }

 return <>
  <Heading title="Reproduce locally" description="Read versioned local demonstrations and inspect the scope of published experiments."
   aside={<Link className="button" href="/harbor/">Run with Harbor</Link>}/>
  {projects.value&&projects.value.rows.length>0&&<Panel title="Reproduction scope">
   <div className="filters">
    <label>Project<select value={project?.slug??""} onChange={event=>change({project:event.currentTarget.value||null,env:null,guide:null})}>
     <option value="">Choose a project</option>
     {projects.value.rows.map(row=><option key={row.slug} value={row.slug}>{labels[row.slug]}</option>)}
    </select></label>
    {project&&environments.value&&<label>Environment<select value={environment?.key??""}
     onChange={event=>change({env:event.currentTarget.value||null,guide:null})}>
     <option value="">Project guides</option>
     {environment&&!environments.value.rows.some(row=>row.key===environment.key)&&
      <option value={environment.key}>{environment.title} · {environmentVersionLabel(environment.version)}</option>}
     {environments.value.rows.map(row=><option key={row.key} value={row.key}>{row.title} · {environmentVersionLabel(row.version)}</option>)}
    </select></label>}
    {guides.length>1&&<label>Guide<select value={selected?.id??""} onChange={event=>change({guide:event.currentTarget.value||null})}>
     {!selected&&<option value="">Choose an audited guide</option>}
     {guides.map(entry=><option key={entry.id} value={entry.id}>{entry.title}</option>)}
    </select></label>}
   </div>
  </Panel>}
  {body}
 </>;
}

function GuideDetails({project,audited,guide,environment}:{
 project:Project;audited:ReproductionProject;guide:ReproductionGuide;environment?:RecordMap["environment"];
}){
 const receipt=reproductionVerification(audited,guide);
 const demo=guide.availability==="documented_demo";
 const availability=demo?receipt?"Locally verified demo":"Documented public demo":
  guide.availability==="restricted"?"Not available / restricted":"Historical evidence inspection";
 const scope=environment?`${environment.title} · ${environmentVersionLabel(environment.version)}`:
  guide.scope.version?environmentVersionLabel(guide.scope.version):labels[project.slug];
 const context={project:project.slug,env:environment?.key};
 return <>
  <Panel title={guide.title} aside={<Badge>{availability}</Badge>}>
   <div className="panel-body">
    <p>{guide.purpose}</p>
    <Facts items={[
     ["Scope",scope],
     ["Source checkout",<a className="source-link" href={repo(project.slug)+"/tree/"+project.sha} key="pin" target="_blank" rel="noreferrer"><code>{project.sha}</code></a>],
     ["Use",demo?"Local demonstration":"Evidence inspection only"],
     ["Install network",guide.installNetwork==="may_require"?"Clone and initial dependency install may require network access.":"No local installation."],
     ...(guide.shell?[["Shell","PowerShell or a POSIX shell"] as [string,string]]:[]),
     ["Model provider and paid services",demo?"None required for these commands.":"No provider execution."],
     ["Local effects",guide.sideEffects],
    ]}/>
    {guide.prerequisites.length>0&&<><h3>Prerequisites</h3><ul className={styles.noteList}>
     {guide.prerequisites.map(item=><li key={item}>{item}</li>)}
    </ul></>}
    <div className="related"><Link className="quiet-link" href={href("/quality/",context)}>Related quality evidence</Link>
     <Link className="quiet-link" href={href("/projects/"+project.slug+"/")}>Project overview</Link></div>
   </div>
  </Panel>
  <Panel title={demo?"Local steps":"Source walkthrough"}>
   <ol className={styles.steps}>{guide.steps.map(item=><li key={item.id}>
    <GuideStep project={project} audited={audited} step={item} />
   </li>)}</ol>
  </Panel>
  {receipt&&<VerificationReceipt receipt={receipt} />}
  <Panel title="Evidence limits"><ul className={`panel-body ${styles.noteList}`}>
   {guide.limitations.map(item=><li key={item}>{item}</li>)}
  </ul></Panel>
 </>;
}

function GuideStep({project,audited,step}:{project:Project;audited:ReproductionProject;step:ReproductionStep}){
 const command=reproductionCommand(project,step);
 const workingDirectory=step.kind==="clone"?"Parent directory for the fresh checkout":"reviewer-"+project.slug;
 return <>
  <h3>{step.title}</h3>
  {command&&<>
   <p className="meta">Working directory · {workingDirectory}</p>
   <TechnicalBlock value={command} label={step.title.toLowerCase()} />
  </>}
  <p>{command&&<strong>Expected · </strong>}{step.expected}</p>
  <ul className={styles.linkList} aria-label="Pinned sources">{step.sources.map(key=>{
   const source=audited.references[key];
   return <li key={key}><a className="source-link" href={sourceHref(project.slug,project.sha,source)} target="_blank" rel="noreferrer">
    <code>{source.path} · {source.start}–{source.end}</code></a></li>;
  })}</ul>
 </>;
}

function VerificationReceipt({receipt}:{receipt:ReproductionVerification}){
 const outcome=receipt.swgOutcome;
 return <Panel title="Observed local verification">
  <div className="panel-body">
   <p>{receipt.observed}</p>
   <Facts items={[
    ["Observed at",<time key="observed" dateTime={receipt.observedAt}>{receipt.observedAt}</time>],
    ["Runtime",`${receipt.platform} · Python ${receipt.pythonVersion} · uv ${receipt.uvVersion}`],
    ["Setup",receipt.setup],
    ...(outcome?[
     ["Generated instance",<code key="instance">{outcome.environmentId}</code>],
     ["Submitted episode",<code key="episode">{outcome.episodeId}</code>],
     ["Manifest SHA-256",<code key="digest">{outcome.manifestSha256}</code>],
     ["Recorded actions",outcome.actions],
     ["Reference score",outcome.referenceScore],
     ["Standalone evaluator score",outcome.standaloneScore],
    ] as Parameters<typeof Facts>[0]["items"]:[]),
   ]}/>
   <ul className={styles.noteList}>{receipt.commands.map(command=><li key={command.stepId}>
    <code>{command.command}</code> · Exit {command.exitCode}
   </li>)}</ul>
  </div>
 </Panel>;
}
