"use client";
import {useEffect,useId,useRef,useState,useSyncExternalStore} from "react";
import Link from "next/link";
import {ChevronLeft,ChevronRight,Maximize,Minus,Pause,Play,Plus,RotateCcw} from "lucide-react";
import type {RecordMap,Slug} from "@/lib/contracts";
import {useCollectionProjects} from "@/lib/collection-projects";
import {environmentGraph,environmentGuide,workspaceFamilyGuide} from "@/lib/environment-guides";
import {href,labels} from "@/lib/routing";
import {graphConnector,graphDetail,layoutPoint,nodeHeight,nodeWidth} from "@/lib/graph-detail";
import {useRecords} from "@/lib/use-records";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem,Provenance} from "./common";
import {environmentVersionLabel,ProjectNav} from "./project-nav";
import {useUrl} from "@/lib/use-url";
import {InspectorSplitter,useInspectorWidth} from "./technical";

type Graph=RecordMap["graph"];
type EnvironmentRow=RecordMap["environment"];
const compactQuery="(max-width: 700px)",reduceQuery="(prefers-reduced-motion: reduce)";
function subscribeViewport(query:string,callback:()=>void){
 const media=window.matchMedia(query);
 media.addEventListener("change",callback);
 return ()=>media.removeEventListener("change",callback);
}
const subscribeCompact=(callback:()=>void)=>subscribeViewport(compactQuery,callback);
const subscribeReduced=(callback:()=>void)=>subscribeViewport(reduceQuery,callback);
const desktop=()=>false;

function groupEnvironments(rows:EnvironmentRow[],label:(row:EnvironmentRow)=>string){
 const groups=new Map<string,EnvironmentRow[]>();
 for(const row of rows){
  const key=label(row);
  const group=groups.get(key);
  if(group)group.push(row);else groups.set(key,[row]);
 }
 return [...groups];
}

export function Internals({project}:{project?:Slug}){
 const projects=useCollectionProjects();
 const {params,change}=useUrl(),env=params.get("env"),family=params.get("family");
 const environmentList=useRecords("environment",{project,size:100},!!project);
 const definition=environmentList.value?.rows.find(row=>row.key===env);
 const chosen=params.get("graph"),families=[...new Set(environmentList.value?.rows.map(row=>row.family))];
 const familyDefinition=!env&&project==="synthetic-workspace-gym"&&family&&families.includes(family)?workspaceFamilyGuide(family):undefined;
 const guide=definition?environmentGuide(definition):familyDefinition;
 const {value,error}=useRecords("graph",{project,size:50},!!project);
 const overview=value?.rows.find(g=>g.id===chosen)??value?.rows.find(g=>g.id!=="counterfactual"&&g.id!=="enterprise")??value?.rows[0];
 const row=definition&&guide?environmentGraph(definition,guide):familyDefinition?environmentGraph({key:family!,project:"synthetic-workspace-gym",title:familyDefinition.title,source:familyDefinition.source},familyDefinition):overview;
 const guideTitle=definition?.title??familyDefinition?.title;
 return <><Heading title={guideTitle?guideTitle+" internals":"Environment internals"} description={guide?.scenario.why??"Inspect the project lifecycle or open the architecture of a documented scenario."}
  aside={definition&&<Link className="button" href={href("/environment/",{project,env})}>Environment profile</Link>}/>
 {project&&<ProjectNav project={project} selected="internals" env={definition?.key}/>}
 {!project?<Panel title="Choose a project"><div className="panel-body">{projects.map(p=><Link className="quiet-link" key={p} href={href("/internals/",{project:p})}>{labels[p]}</Link>)}</div></Panel>:
 error||environmentList.error?<Problem text={(error||environmentList.error)!}/>:!value||!environmentList.value?<Loading/>:<>
 <div className="actions">
  <label className="field architecture-selector">Architecture scope<select value={env??(familyDefinition?"family:"+family:"")} onChange={e=>{
   const scope=e.target.value,isFamily=scope.startsWith("family:");
   change({env:isFamily?null:scope,family:isFamily?scope.slice(7):null,graph:null,node:null});
  }}>
   <option value="">Project overview</option>
   {env&&!definition&&<option value={env}>Scenario outside this collection</option>}
   {project==="synthetic-workspace-gym"&&<optgroup label="Workspace families">{families.map(id=><option key={id} value={"family:"+id}>{workspaceFamilyGuide(id)?.title??id} · family</option>)}</optgroup>}
   {groupEnvironments(environmentList.value.rows,row=>row.version).map(([version,rows])=><optgroup key={version} label={environmentVersionLabel(version)}>
    {rows.map(item=><option key={item.key} value={item.key}>{item.title}</option>)}
   </optgroup>)}
  </select></label>
  {!env&&!familyDefinition&&value.rows.length>1&&<label className="field architecture-selector">Architecture diagram<select value={row?.id??""} onChange={e=>change({graph:e.target.value,node:null})}>{value.rows.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></label>}
  {(env||familyDefinition)&&<Link className="button" href={href("/internals/",{project})}>Project architecture</Link>}
 </div>
 {env&&(!definition||!guide)?<Empty title="Scenario architecture outside this collection" text="Choose a scenario from the architecture selector."/>:
  row?<GraphPanel key={row.id} graph={row} environment={definition} guide={guide} family={familyDefinition?family??undefined:undefined}/>:<Empty title="Project architecture outside this collection" text="Use the scenario registry to explore documented internals."/>}
 {!env&&<ScenarioArchitectures rows={environmentList.value.rows.filter(row=>!familyDefinition||row.family===family)}/>}
 </>}</>;
}
function ScenarioArchitectures({rows}:{rows:EnvironmentRow[]}){
 const versions=groupEnvironments(rows,row=>row.version);
 return <Panel title="Scenario architectures" aside={<Badge>{rows.length} environment definitions</Badge>}>
  {versions.length===0?<Empty title="No scenario definitions in this collection"/>:versions.map(([version,items])=><section className="scenario-version" key={version}>
   <h3>{environmentVersionLabel(version)}</h3>
   <div className="scenario-index">{groupEnvironments(items,row=>row.family).map(([family,scenarios])=><div className="scenario-family" key={family}>
    <h4>{scenarios[0].project==="synthetic-workspace-gym"?<Link prefetch={false} href={href("/internals/",{project:scenarios[0].project,family})} className="quiet-link" aria-label={(workspaceFamilyGuide(family)?.title??family)+" family architecture"}>{workspaceFamilyGuide(family)?.title??family} <ChevronRight size={13}/></Link>:family.replaceAll("_"," ")}</h4>
    <ul>{scenarios.map(item=><li key={item.key}><Link prefetch={false} className="quiet-link" href={href("/internals/",{project:item.project,env:item.key})}>{item.title} <ChevronRight size={13}/></Link></li>)}</ul>
   </div>)}</div>
  </section>)}
 </Panel>;
}
function GraphPanel({graph:g,environment,guide,family}:{graph:Graph;environment?:RecordMap["environment"];guide?:ReturnType<typeof environmentGuide>;family?:string}){
 const {params,change}=useUrl();
 const [step,setStep]=useState(0),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1);
 const [view,setView]=useState<"diagram"|"list">();
 const compact=useSyncExternalStore(subscribeCompact,()=>window.matchMedia(compactQuery).matches,desktop);
 const mode=view??(compact?"list":"diagram");
 const [zoom,setZoom]=useState(1);
 const [offset,setOffset]=useState({x:0,y:0});
 const inspector=useInspectorWidth(280);
 const drag=useRef<{x:number;y:number;pointer:number}|null>(null);
 const reduced=useSyncExternalStore(subscribeReduced,()=>window.matchMedia(reduceQuery).matches,desktop);
 const project=useRecords("project",{project:g.project,size:1});
 const projectVersion=project.value?.rows[0];
 const arrow=useId();
 const last=g.steps.length-1,active=g.steps[step];
 const selectedId=params.get("node");
 const heldNode=g.nodes.find(n=>n.id===selectedId);
 const node=heldNode??g.nodes.find(n=>n.id===active.nodes[0])??g.nodes[0];
 const following=!heldNode;
 const select=(id:string)=>change({node:id},true);
 useEffect(()=>{
  if(!playing)return;
  const timer=window.setTimeout(()=>{if(step>=last){setPlaying(false);return;}setStep(step+1);},2900/speed);
  return ()=>window.clearTimeout(timer);
 },[playing,step,last,speed]);
 function moveStep(n:number){setStep(Math.min(last,Math.max(0,n)));setPlaying(false);}
 function fit(){setZoom(1);setOffset({x:0,y:0});}
 const positions=new Map(g.nodes.map((n,index)=>[n.id,guide?scenarioPoint(index,guide.positions?.[index]):layoutPoint(g.id,n.id,index)]));
 const height=Math.max(360,...Array.from(positions.values(),p=>p[1]+115));
 const width=694;
 const stage=guide?.stages[Number(node.id)];
 const detail=stage??graphDetail(g.id,node.id);
 const upstream=g.edges.filter(e=>e.to===node.id).map(e=>g.nodes.find(n=>n.id===e.from)!.label);
 const downstream=g.edges.filter(e=>e.from===node.id).map(e=>g.nodes.find(n=>n.id===e.to)!.label);
 return <Panel title={g.title} aside={<Badge>{family?"Family architecture walkthrough":guide?"Scenario implementation walkthrough":"Conceptual architecture walkthrough"}</Badge>}>
 <div className="graph-region" style={inspector.style}>
 <div className="graph-components"><h3>Components</h3><ul className="component-list" aria-label="Architecture components">{g.nodes.map(n=><li key={n.id}><button aria-pressed={n.id===node.id} onClick={()=>select(n.id)} data-active={active.nodes.includes(n.id)}>{n.label}</button></li>)}</ul></div>
 <div className="graph-view">
 <div className="graph-toolbar">
 <button className="icon-button" aria-label="Previous step" disabled={step===0} onClick={()=>moveStep(step-1)}><ChevronLeft size={16}/></button>
 <button className="button" onClick={()=>{if(playing)setPlaying(false);else{if(step===last)setStep(0);setPlaying(true);}}}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?"Pause":"Play"}</button>
 <button className="icon-button" aria-label="Next step" disabled={step===last} onClick={()=>moveStep(step+1)}><ChevronRight size={16}/></button>
 <button className="icon-button" aria-label="Reset walkthrough" onClick={()=>{moveStep(0);fit();change({node:null},true);}}><RotateCcw size={15}/></button>
 <label className="field"><span className="sr-only">Playback speed</span><select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.5,1,2].map(x=><option key={x} value={x}>{x}×</option>)}</select></label>
 <button className="button" aria-pressed={following} onClick={()=>change({node:following?node.id:null},true)}>Follow playback</button>
 <button className="button" onClick={()=>setView(mode==="diagram"?"list":"diagram")}>{mode==="diagram"?"List view":"Diagram view"}</button>
 {mode==="diagram"&&<><button className="icon-button" aria-label="Zoom out" disabled={zoom<=.7} onClick={()=>setZoom(z=>Math.max(.7,z-.2))}><Minus size={15}/></button><button className="icon-button" aria-label="Zoom in" disabled={zoom>=2} onClick={()=>setZoom(z=>Math.min(2,z+.2))}><Plus size={15}/></button><button className="icon-button" aria-label="Fit diagram" onClick={fit}><Maximize size={15}/></button></>}
 </div>
 {mode==="diagram"&&<div className="graph-canvas" role="region" tabIndex={0} aria-label="Architecture diagram. Use the component list to select a node. Use arrow keys to pan." onKeyDown={e=>{const dirs:Record<string,[number,number]>={ArrowLeft:[20,0],ArrowRight:[-20,0],ArrowUp:[0,20],ArrowDown:[0,-20]};const dir=dirs[e.key];if(e.target===e.currentTarget&&dir){e.preventDefault();setOffset(o=>({x:o.x+dir[0],y:o.y+dir[1]}));}}}>
 <svg viewBox={"0 0 "+width+" "+height} aria-hidden="true" onPointerDown={e=>{if((e.target as Element).closest(".node")||e.pointerType==="touch")return;drag.current={x:e.clientX-offset.x,y:e.clientY-offset.y,pointer:e.pointerId};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{const d=drag.current;if(d?.pointer===e.pointerId)setOffset({x:e.clientX-d.x,y:e.clientY-d.y});}} onLostPointerCapture={()=>{drag.current=null;}}>
 <defs><marker id={arrow} markerWidth="7" markerHeight="7" refX="7" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="var(--edge)"/></marker><marker id={arrow+"-active"} markerWidth="7" markerHeight="7" refX="7" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="var(--accent)"/></marker></defs>
 <g transform={"translate("+offset.x+" "+offset.y+") scale("+zoom+")"}>
 {g.edges.map(e=>{
  const p=graphConnector(positions.get(e.from)!,positions.get(e.to)!);
  const highlight=active.nodes.includes(e.from)&&active.nodes.includes(e.to);
  return <g key={e.from+"-"+e.to}><title>{e.label}</title><path className={"graph-edge"+(highlight?" highlight":"")} d={p.d} markerEnd={"url(#"+arrow+(highlight?"-active":"")+")"}/><text x={p.lx} y={p.ly} textAnchor="middle" className="graph-edge-label">{e.label}</text>
   {highlight&&playing&&!reduced&&<circle key={step+":"+speed} r="3.5" className="graph-packet"><animateMotion dur={(1.25/speed)+"s"} path={p.d} repeatCount="indefinite"/></circle>}
  </g>;
 })}
 {g.nodes.map(n=>{
  const [x,y]=positions.get(n.id)!;
  return <g key={n.id} className={"node"+(node.id===n.id?" selected":"")+(active.nodes.includes(n.id)?" highlight":"")} data-kind={n.boundary} transform={"translate("+x+" "+y+")"} onClick={()=>select(n.id)}>
   <title>{n.label}</title><rect className="node-body" width={nodeWidth} height={nodeHeight} rx="6"/>
   {node.id===n.id&&<rect className="node-selection" x="-4" y="-4" width={nodeWidth+8} height={nodeHeight+8} rx="9"/>}
   <circle cx="13" cy="20" r="3" fill={active.nodes.includes(n.id)?"var(--accent)":"var(--edge)"}/>
   <foreignObject x={23} y={11} width={nodeWidth-34} height={37}><div className="graph-node-label">{n.label}</div></foreignObject>
   <text x="13" y={nodeHeight-13} className="graph-boundary">{n.boundary}</text>
  </g>;
 })}
 </g></svg></div>}
 {mode==="diagram"&&<ul className="graph-legend" aria-label="Diagram legend">
  <li><i data-example="agent"/>Agent-visible</li><li><i data-example="runtime"/>Runtime</li><li><i data-example="evaluator"/>Trusted evaluator</li><li><i data-example="artifact"/>Artifact</li><li><i data-example="active"/>Active phase</li><li><i data-example="selected"/>Selected component</li>
 </ul>}
 <nav className="graph-stepper" aria-label="Walkthrough stages">{g.steps.map((item,i)=><button key={i} aria-current={step===i?"step":undefined} onClick={()=>moveStep(i)}><span>{i+1}</span><strong>{item.title}</strong></button>)}</nav>
 <div className="step-description" aria-live={playing?"off":"polite"}><p className="meta">Active phase · Step {step+1} of {g.steps.length}</p><h3>{active.title}</h3><p>{active.description}</p><p className="meta">Explanatory playback uses fixed step timing.</p></div>
 </div><InspectorSplitter width={inspector.width} setWidth={inspector.setWidth} label="Resize component inspector"/><aside className="graph-inspector" aria-label="Component inspector">
 <p className="meta">Selected component · {following?"Follows playback":"Pinned for inspection"}</p><h3>{node.label}</h3><div><Badge>{node.boundary}</Badge></div><p>{node.summary}</p>
 {detail&&<div className="inspector-interface"><p><strong>Inputs</strong>{detail.input}</p><p><strong>Outputs</strong>{detail.output}</p><p><strong>What to check</strong>{detail.check}</p></div>}
 <Facts items={[["Upstream",upstream.join(", ")||"Start of flow"],["Downstream",downstream.join(", ")||"End of flow"]]}/>
 {projectVersion&&<><Provenance project={g.project} reference={stage?.source??g.source} version={projectVersion}>Implementation reference</Provenance>
 <Provenance project={g.project} reference={g.original} version={projectVersion}>{family?"Family definition":guide?"Scenario definition":"Original source diagram"}</Provenance></>}
 <Link className="quiet-link" href={href("/samples/",{project:g.project,env:environment?.key,family})}>{g.project==="offsec-gym"?"Inspect range examples":"Inspect task samples"}</Link>
 <Link className="quiet-link" href={href("/runs/",{project:g.project,env:g.project==="offsec-gym"?undefined:environment?.key})}>{g.project==="offsec-gym"?"Browse published run cohorts":"Browse recorded runs"}</Link>
 </aside></div></Panel>;
}

function scenarioPoint(index:number,position?:[number,number]):[number,number]{
 const row=Math.floor(index/3),column=index%3;
 const [x,y]=position??[row%2===0?column:2-column,row];
 return [26+x*234,64+y*144];
}
