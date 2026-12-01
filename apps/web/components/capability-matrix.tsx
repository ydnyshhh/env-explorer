"use client";

import Link from "next/link";
import {ArrowUpRight,CircleCheck,CircleDot,CircleHelp,CircleMinus,Info} from "lucide-react";
import {useEffect,useMemo,useRef,useState,type FormEvent,type RefObject} from "react";
import {
 capabilityDefinitions,capabilityStatusDescriptions,capabilityStatusLabels,filterCapabilityDefinitions,
 getCapabilityClaim,getScopedCapabilityClaims,getTechnicalCharacteristic,matchesCapabilityScope,technicalProperties,verifyCapabilityProject,
 type CapabilityProject,
} from "@/lib/capabilities";
import {slugs,type RecordMap,type Slug} from "@/lib/contracts";
import {asSlug,href,labels,sourceHref} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Empty,Facts,Heading,Loading,Panel,Problem} from "./common";
import {environmentVersionLabel} from "./project-nav";
import styles from "./capability-matrix.module.css";

type Environment = RecordMap["environment"];
type Definition = (typeof capabilityDefinitions)[number];
type Claim = ReturnType<typeof getCapabilityClaim>;
type Source = Claim["sources"][number];
type Status = Claim["status"];

const groups = [...new Set(capabilityDefinitions.map(definition=>definition.group))];
const statusIcons = {core:CircleCheck,partial:CircleDot,not_primary:CircleMinus,unverified:CircleHelp};
const statuses = ["core","partial","not_primary","unverified"] as const;
const sourceKinds = {implementation:"Implementation",contract:"Contract",test:"Test",documentation:"Documentation"};
const environmentKey = /^[A-Za-z0-9_:/.-]{1,200}$/;

function StatusMark({status}:{status:Status}){
 const Icon=statusIcons[status];
 return <span className={styles.status}><Icon size={16} aria-hidden="true"/><span>{capabilityStatusLabels[status]}</span></span>;
}

function SourceLinks({project,sources}:{project:Slug;sources:readonly Source[]}){
 if(!sources.length)return null;
 return <ul className={styles.sources} aria-label="Pinned source references">
  {sources.map(ref=><li key={ref.revision+"/"+ref.path+"/"+ref.start+"/"+ref.end}>
   <a className="source-link" href={sourceHref(project,ref.revision,ref)} target="_blank" rel="noreferrer">
    <code>{ref.path}:{ref.start}{ref.end&&ref.end!==ref.start?"–"+ref.end:""}</code>
    <ArrowUpRight size={13} aria-hidden="true"/>
   </a>
   <span className="meta">{sourceKinds[ref.evidenceKind]}</span>
  </li>)}
 </ul>;
}

function ClaimEvidence({claim}:{claim:Claim}){
 return <div className={styles.claim}>
  <StatusMark status={claim.status}/>
  <p>{claim.explanation}</p>
  <Facts items={[
   ["Implementation scope",claim.scope.label],
   ["Source revision",claim.sources.length>0?<code key="revision" title={claim.projectRevision}>{claim.projectRevision.slice(0,12)}</code>:null],
   ["Limitations",claim.limitations],
  ]}/>
  <SourceLinks project={claim.project} sources={claim.sources}/>
 </div>;
}

function EvidenceInspector({section,project,definition,environment,environmentPending,environmentUnavailable,auditedEnvironments,onEnvironment,onClose}:{
 section: RefObject<HTMLElement|null>;
 project:CapabilityProject;
 definition:Definition;
 environment?:Environment;
 environmentPending:boolean;
 environmentUnavailable:boolean;
 auditedEnvironments:Environment[];
 onEnvironment:(key:string)=>void;
 onClose:()=>void;
}){
 const scoped=environment?getCapabilityClaim(project,definition.id,environment):undefined;
 const documented=environment?technicalProperties.flatMap(property=>{
  const characteristic=getTechnicalCharacteristic(project,property.id,environment);
  return characteristic.availability==="documented"?[{property,characteristic}]:[];
 }):[];
 const {access,offline,localResearch}=useResearch();
 const samples=useRecords("task",{project:project.slug,environment:environment?.key,size:1},
  !!environment&&project.slug!=="offsec-gym"&&(access==="authorized"||offline||localResearch));
 return <section id="capability-evidence" ref={section} className={"panel "+styles.inspector}
  aria-labelledby="capability-evidence-heading" tabIndex={-1}>
  <div className="panel-head">
   <h2 id="capability-evidence-heading">{definition.label} · {labels[project.slug]}</h2>
   <button type="button" className="button" onClick={onClose}>Close evidence</button>
  </div>
  <div className="panel-body">
   <p className="muted">{definition.definition}</p>
   {(auditedEnvironments.length>0||environment||environmentPending||environmentUnavailable)&&
    <label className={"field "+styles.scopeField}>Evidence scope
     <select value={environment?.key??""} onChange={event=>onEnvironment(event.currentTarget.value)}>
      <option value="">Project classification</option>
      {environment&&!auditedEnvironments.some(option=>option.key===environment.key)&&
       <option value={environment.key}>{environment.title} · {environmentVersionLabel(environment.version)}</option>}
      {auditedEnvironments.map(option=><option key={option.key} value={option.key}>
       {option.title} · {environmentVersionLabel(option.version)}
      </option>)}
     </select>
    </label>}
   {environmentPending?<Loading/>:environmentUnavailable?<div className="related">
    <p className="meta">The requested environment is unavailable in this source. Showing the project classification.</p>
    <button type="button" className="button" onClick={()=>onEnvironment("")}>Clear environment scope</button>
   </div>:null}
   {environment&&scoped&&<div className={styles.scoped}>
    <h3>{environment.title} · {environmentVersionLabel(environment.version)}</h3>
    <ClaimEvidence claim={scoped}/>
    {documented.length>0&&<details className={styles.sourceDetails}>
     <summary>Technical details for this environment</summary>
     {documented.map(({property,characteristic})=><div className={styles.claim} key={property.id}>
      <h4>{property.label}</h4>
      <p>{characteristic.summary}</p>
      <p className="meta">{characteristic.limitations}</p>
      <SourceLinks project={project.slug} sources={characteristic.sources}/>
     </div>)}
    </details>}
   </div>}
   <div className={styles.claim}>
    <h3>Project classification</h3>
    <ClaimEvidence claim={getCapabilityClaim(project,definition.id)}/>
   </div>
   <nav className="related" aria-label="Related environment evidence">
    <Link prefetch={false} className="button" href={href("/projects/"+project.slug+"/")}>Project overview</Link>
    {environment&&<Link prefetch={false} className="button" href={href("/environment/",{project:project.slug,env:environment.key})}>Environment profile</Link>}
    <Link prefetch={false} className="button" href={href("/internals/",{project:project.slug,env:environment?.key})}>Explore internals</Link>
    {environment&&!!samples.value?.count&&<Link prefetch={false} className="button" href={href("/samples/",{project:project.slug,env:environment.key})}>Browse task samples</Link>}
   </nav>
  </div>
 </section>;
}

function Characteristics({projects}:{projects:CapabilityProject[]}){
 if(!projects.length)return null;
 return <Panel title="Technical characteristics">
  <div className={styles.tableViewport} role="region" aria-label="Scrollable technical characteristics" tabIndex={0}>
   <table className={styles.table+" "+styles.characteristics} aria-label="Technical characteristics">
    <thead><tr><th scope="col">Property</th>
     {projects.map(project=><th scope="col" key={project.slug}>{labels[project.slug]}</th>)}
    </tr></thead>
    <tbody>{technicalProperties.map(property=><tr key={property.id}>
     <th scope="row">{property.label}</th>
     {projects.map(project=>{
      const characteristic=getTechnicalCharacteristic(project,property.id);
      return <td key={project.slug}>
       {characteristic.availability==="unverified"&&<strong>Not documented</strong>}
       <p>{characteristic.summary}</p>
       <details className={styles.sourceDetails}>
        <summary aria-label={"Source and scope for "+property.label+" · "+labels[project.slug]}>Source and scope</summary>
        <p className="meta">{characteristic.scope.label}</p>
        {characteristic.limitations&&<p className="meta">{characteristic.limitations}</p>}
        <SourceLinks project={project.slug} sources={characteristic.sources}/>
       </details>
      </td>;
     })}
    </tr>)}</tbody>
   </table>
  </div>
 </Panel>;
}

export function CapabilityMatrix(){
 const {access,offline,localResearch,source}=useResearch();
 const {params,change}=useUrl();
 const registry=useRecords("project",{size:100});
 const environments=useRecords("environment",{size:100});
 const currentProjects=useMemo(()=>registry.value&&slugs.flatMap(slug=>{
  const matches=registry.value!.rows.filter(row=>row.slug===slug);
  return matches.length===1?matches:[];
 }),[registry.value]);
 const [verified,setVerified]=useState<{records:NonNullable<typeof currentProjects>;projects:CapabilityProject[]}>();
 useEffect(()=>{
  if(!currentProjects)return;
  let active=true;
  void Promise.all(currentProjects.map(verifyCapabilityProject)).then(projects=>{
   if(active)setVerified({records:currentProjects,projects});
  });
  return ()=>{active=false;};
 },[currentProjects]);
 const available=verified&&verified.records===currentProjects?verified.projects:undefined;
 const projectFilter=params.get("projects");
 const requestedProjects=(projectFilter??"").split(",").slice(0,slugs.length).map(asSlug).filter(Boolean);
 const projects=(available??[]).filter(project=>projectFilter!=="none"&&(!requestedProjects.length||requestedProjects.includes(project.slug)));
 const project=projects.find(item=>item.slug===asSlug(params.get("project")));
 const query=(params.get("q")??"").trim().slice(0,80);
 const group=groups.find(item=>item===params.get("group"))??"";
 const differencesOnly=params.get("differences")==="1";
 const rows=filterCapabilityDefinitions(query,group,projects,differencesOnly&&projects.length>=2);
 const requestedCapability=params.get("capability");
 const definition=rows.find(row=>row.id===requestedCapability)??(!requestedCapability&&project?rows[0]:undefined);
 const requestedEnvironment=params.get("env");
 const requestedKey=requestedEnvironment&&environmentKey.test(requestedEnvironment)?requestedEnvironment:undefined;
 const related=environments.value?.rows.filter(row=>row.project===project?.slug)??[];
 const listed=related.filter(row=>row.key===requestedKey);
 const exactRequired=!!project&&!!definition&&!!requestedKey&&!!environments.value&&
  environments.value.count>environments.value.rows.length&&listed.length===0;
 const exact=useRecords("environment",{project:project?.slug,id:requestedKey,size:2},exactRequired);
 const exactMatch=exact.value?.count===1?exact.value.rows.find(row=>row.key===requestedKey&&row.project===project?.slug):undefined;
 const environment=listed.length===1?listed[0]:exactMatch;
 const environmentPending=!!requestedKey&&!environments.error&&(!environments.value||exactRequired&&!exact.value&&!exact.error);
 const environmentUnavailable=!!requestedEnvironment&&!environment&&!environmentPending;
 const claims=project&&definition?getScopedCapabilityClaims(project,definition.id):[];
 const auditedEnvironments=project&&definition?related.filter(candidate=>
  related.filter(row=>row.key===candidate.key).length===1&&claims.some(claim=>matchesCapabilityScope(claim.scope,candidate)),
 ).sort((a,b)=>a.track.localeCompare(b.track)||a.version.localeCompare(b.version)||a.title.localeCompare(b.title)):[];
 const selectedKey=project&&definition?project.slug+"/"+definition.id:undefined;
 const inspector=useRef<HTMLElement>(null);
 const focusSelection=useRef<string|null>(null);
 const focusCell=useRef<string|null>(null);

 useEffect(()=>{
  if(!selectedKey&&focusCell.current){
   document.getElementById(focusCell.current)?.focus();
   focusCell.current=null;
  }
  if(selectedKey&&focusSelection.current===selectedKey&&inspector.current){
   inspector.current.focus();
   focusSelection.current=null;
  }
 },[selectedKey,source]);

 function toggleProject(slug:Slug,checked:boolean){
  if(!available)return;
  const next=available.filter(item=>item.slug===slug?checked:projects.includes(item));
  change({
   projects:next.length===available.length?null:next.map(item=>item.slug).join(",")||"none",
   ...(project?.slug===slug&&!checked?{project:null,capability:null,env:null}:{}),
   ...(next.length<2?{differences:null}:{}),
  });
 }

 function filterText(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const text=new FormData(event.currentTarget).get("q");
  if(typeof text==="string")change({q:text.trim().slice(0,80)});
 }

 function selectCell(item:CapabilityProject,row:Definition){
  const key=item.slug+"/"+row.id;
  if(key===selectedKey&&inspector.current){
   inspector.current.focus();
   return;
  }
  focusSelection.current=key;
  change({project:item.slug,capability:row.id,env:project?.slug===item.slug?requestedKey??null:null});
 }

 function closeEvidence(){
  focusCell.current=selectedKey?"capability-cell-"+selectedKey.replace("/","-"):null;
  change({project:null,capability:null,env:null});
 }

 const scope=offline?"Offline review":localResearch?"Local research":access==="authorized"?"Reviewer collection":"Public catalog";
 const registryCount=environments.value&&environments.value.rows.length===environments.value.count?
  environments.value.rows.filter(row=>projects.some(item=>item.slug===row.project)).length:undefined;
 const showReset=!!query||!!group||!!projectFilter||differencesOnly;
 return <div className={styles.workspace} data-capability-matrix>
  <Heading title="Environment capabilities" description="Compare supported environment mechanics, verification methods and integration surfaces."/>
  {registry.error?<Problem text={registry.error}/>:!available?<Loading/>:available.length===0?
   <Panel><Empty title="No project definitions available" text="The comparison will appear when the current source provides project definitions."/></Panel>:
   <>
    <div className={"notice "+styles.sourceNotice}>
     <Info size={16} aria-hidden="true"/>
     <div>
      <strong>{scope}</strong>
      <p>Classifications describe supported environment mechanics. Task and run pages show the evidence available to this source.</p>
      {project&&definition&&environment&&<p className="meta">Selected environment · {environment.title} · {environmentVersionLabel(environment.version)}</p>}
     </div>
     {project&&definition&&<button type="button" className="button" aria-controls="capability-evidence"
      onClick={()=>inspector.current?.focus()}>View selected evidence</button>}
    </div>
    <Panel title="Capability matrix" aside={<span className="meta" aria-live="polite">{projects.length} projects · {rows.length} capabilities
     {registryCount!==undefined?" · "+registryCount+" definitions":""}</span>}>
     <div className={styles.controls}>
      <form key={query} onSubmit={filterText} className={styles.search}>
       <label className="field">Search capabilities<input type="search" name="q" defaultValue={query} maxLength={80}/></label>
       <button type="submit" className="button">Search</button>
      </form>
      <label className="field">Capability group
       <select value={group} onChange={event=>change({group:event.currentTarget.value})}>
        <option value="">All groups</option>
        {groups.map(item=><option key={item}>{item}</option>)}
       </select>
      </label>
      <label className="inline-check">
       <input type="checkbox" disabled={projects.length<2} checked={differencesOnly&&projects.length>=2}
        onChange={event=>change({differences:event.currentTarget.checked?"1":null})}/>
       Differences only
      </label>
      {showReset&&<button type="button" className="button" onClick={()=>change({q:null,group:null,projects:null,differences:null})}>Reset filters</button>}
      <fieldset className={styles.projectFilters}>
       <legend>Projects to compare</legend>
       {available.map(item=><label key={item.slug} className="inline-check">
        <input type="checkbox" checked={projects.includes(item)} onChange={event=>toggleProject(item.slug,event.currentTarget.checked)}/>
        {labels[item.slug]}
       </label>)}
      </fieldset>
      {projects.length<2&&<p className={"meta "+styles.filterHelp}>Select at least two projects to compare differences.</p>}
      {projects.length>=2&&differencesOnly&&<p className={"meta "+styles.filterHelp}>Rows need two distinct verified classifications. Not verified indicates missing evidence.</p>}
     </div>
     <ul className={styles.legend} aria-label="Capability status legend">
      {statuses.map(status=><li key={status} title={capabilityStatusDescriptions[status]}><StatusMark status={status}/></li>)}
     </ul>
     {!projects.length?<Empty title="No projects selected" text="Select projects to show their capability classifications."/>:
      !rows.length?<Empty title="No capabilities match the filters" text="Change the search, group or differences filter to see more rows."/>:
      <div className={styles.tableViewport} role="region" aria-label="Scrollable capability matrix" tabIndex={0}>
       <table className={styles.table} aria-label="Environment capability matrix">
        <thead><tr>
         <th scope="col">Capability</th>
         {projects.map(item=><th scope="col" key={item.slug}>{labels[item.slug]}</th>)}
        </tr></thead>
        {groups.map(groupName=>{
         const groupRows=rows.filter(row=>row.group===groupName);
         return groupRows.length>0&&<tbody key={groupName}>
          <tr className={styles.groupRow}><th scope="rowgroup" colSpan={projects.length+1}>{groupName}</th></tr>
          {groupRows.map(row=><tr key={row.id}>
           <th scope="row"><strong>{row.label}</strong></th>
           {projects.map(item=>{
            const {status}=getCapabilityClaim(item,row.id);
            const active=selectedKey===item.slug+"/"+row.id;
            return <td key={item.slug}><button type="button" id={"capability-cell-"+item.slug+"-"+row.id}
             className={styles.cell} aria-pressed={active} aria-controls={active?"capability-evidence":undefined}
             aria-label={row.label+" · "+labels[item.slug]+" · "+capabilityStatusLabels[status]} onClick={()=>selectCell(item,row)}>
             <StatusMark status={status}/>
            </button></td>;
           })}
          </tr>)}
         </tbody>;
        })}
       </table>
      </div>}
    </Panel>
    {project&&definition&&<EvidenceInspector section={inspector} project={project} definition={definition} environment={environment}
     environmentPending={environmentPending} environmentUnavailable={environmentUnavailable} auditedEnvironments={auditedEnvironments}
     onEnvironment={key=>change({env:key})} onClose={closeEvidence}/>}
    <Characteristics projects={projects}/>
    <Panel title="How evidence is scoped"><div className="panel-body">
     <p>Each classification uses the project revision available in this source. Version and track claims apply only to their audited scope.</p>
     <ul className={styles.statusGuide}>
      {statuses.map(status=><li key={status}><strong>{capabilityStatusLabels[status]}</strong><span>{capabilityStatusDescriptions[status]}</span></li>)}
     </ul>
     <Link className="quiet-link" href="/methodology/">Evidence methodology <ArrowUpRight size={13} aria-hidden="true"/></Link>
    </div></Panel>
   </>}
 </div>;
}
