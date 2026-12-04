"use client";
import {useEffect,useRef,useState,type KeyboardEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {Activity,Archive,ArrowDown,ArrowRight,ArrowUp,Box,CornerDownLeft,Database,GitBranch,Search,X} from "lucide-react";
import {slugs,type Slug} from "@/lib/contracts";
import {href,labels} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";

type Item={key:string;label:string;detail:string;url:string;project?:Slug};
const routes:Item[]=[
 {key:"home",label:"Research index",detail:"Overview",url:"/"},
 {key:"case-studies",label:"Case studies",detail:"Review",url:"/case-studies/"},
 {key:"capabilities",label:"Environment capabilities",detail:"Explore",url:"/capabilities/"},
 {key:"quality",label:"Quality reports",detail:"Review",url:"/quality/"},
 {key:"kits",label:"Sample kits",detail:"Review",url:"/reviewer-kits/"},
 {key:"reproduce",label:"Reproduce locally",detail:"Documentation",url:"/reproduce/"},
 {key:"harbor",label:"Run with Harbor",detail:"Local execution",url:"/harbor/"},
 {key:"samples",label:"Task samples",detail:"Evidence",url:"/samples/"},
 {key:"runs",label:"Recorded runs",detail:"Evidence",url:"/runs/"},
 {key:"internals",label:"Environment internals",detail:"Explore",url:"/internals/"},
 {key:"studies",label:"Experiments",detail:"Evidence",url:"/experiments/"},
 {key:"datasets",label:"Dataset profiles",detail:"Evidence",url:"/datasets/"},
 {key:"docs",label:"Methodology",detail:"Documentation",url:"/methodology/"},
 ...slugs.map(project=>({key:project,label:labels[project],detail:"Project",url:"/projects/"+project+"/",project})),
];
function SearchResultIcon({detail}:{detail:string}){
 if(detail.startsWith("Task"))return <Archive size={15}/>;
 if(detail.startsWith("Run"))return <Activity size={15}/>;
 if(detail.startsWith("Dataset"))return <Database size={15}/>;
 if(detail.startsWith("Environment"))return <GitBranch size={15}/>;
 return <Box size={15}/>;
}
export function CommandPalette({project,visibleProjects=slugs}:{project?:Slug;visibleProjects?:readonly Slug[]}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(""),[delayed,setDelayed]=useState(""),[selected,setSelected]=useState(0);
 const search=useRef<HTMLInputElement>(null);
 const previous=useRef<HTMLElement|null>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const router=useRouter();
 const term=query.trim().toLowerCase();
 const searching=open&&term.length>=2&&delayed===term;

 useEffect(()=>{
  const onShortcut=(e:globalThis.KeyboardEvent)=>{
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){
    e.preventDefault();
    previous.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setOpen(true);
   }
  };
  window.addEventListener("keydown",onShortcut);
  return ()=>window.removeEventListener("keydown",onShortcut);
 },[]);
 useEffect(()=>{
  if(!open)return;
  const id=window.setTimeout(()=>setDelayed(term),145);
  return ()=>window.clearTimeout(id);
 },[open,term]);

 const env=useRecords("environment",{q:delayed,size:4},searching);
 const task=useRecords("task",{q:delayed,size:4},searching);
 const run=useRecords("run",{q:delayed,size:3},searching);
 const study=useRecords("study",{q:delayed,size:3},searching);
 const set=useRecords("dataset",{q:delayed,size:3},searching);
 const staticItems=routes.filter(item=>(!item.project||visibleProjects.includes(item.project))&&
  (!term||(item.label+" "+item.detail).toLowerCase().includes(term)));
 const matches=(searching?[
   ...(env.value?.rows.map(row=>({key:"env:"+row.key,label:row.title,detail:"Environment · "+labels[row.project],url:href("/environment/",{project:row.project,env:row.key})}))??[]),
   ...(task.value?.rows.map(row=>({key:"task:"+row.project+":"+row.id,label:row.title,detail:"Task · "+labels[row.project],url:href("/task/",{project:row.project,id:row.id})}))??[]),
   ...(run.value?.rows.map(row=>({key:"run:"+row.project+":"+row.id,label:row.title,detail:"Run · "+labels[row.project],url:href("/run/",{project:row.project,id:row.id})}))??[]),
   ...(study.value?.rows.map(row=>({key:"study:"+row.project+":"+row.id,label:row.title,detail:"Study · "+labels[row.project],url:href("/experiment/",{project:row.project,id:row.id})}))??[]),
   ...(set.value?.rows.map(row=>({key:"dataset:"+row.project+":"+row.id,label:row.title,detail:"Dataset · "+labels[row.project],url:href("/dataset/",{project:row.project,id:row.id})}))??[]),
 ]:[]);
 const items=[
  ...staticItems,
  ...matches,
  ...(term.length>=2?[{key:"all-task-matches",label:"Search all task samples",detail:"Search · "+(project?labels[project]:"All projects"),url:href("/samples/",{project,q:query.trim()})}]:[]),
 ];
 const active=Math.min(selected,Math.max(items.length-1,0));
 const pending=term.length>=2&&(!searching||[env,task,run,study,set].some(result=>!result.value&&!result.error));
 const failed=[env,task,run,study,set].some(result=>result.error);
 const changeOpen=(value:boolean)=>{
  if(value)previous.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  else{setQuery("");setDelayed("");setSelected(0);}
  setOpen(value);
 };
 function go(item:Item){
  changeOpen(false);
  router.push(item.url);
 }
 function handleKeys(event:KeyboardEvent<HTMLInputElement>){
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){
   event.preventDefault();
   if(!items.length)return;
   const index=(active+(event.key==="ArrowDown"?1:items.length-1))%items.length;
   setSelected(index);
   document.getElementById("workspace-command-"+index)?.scrollIntoView({block:"nearest"});
  }else if(event.key==="Enter"&&items[active]){
   event.preventDefault();go(items[active]);
  }
 }
 return <Dialog.Root open={open} onOpenChange={changeOpen}>
  <Dialog.Trigger ref={trigger} className="button command-trigger" aria-label="Search workspace" title="Search workspace (Ctrl or Command + K)"><Search size={15}/><span>Search workspace</span><kbd>Ctrl K</kbd></Dialog.Trigger>
  <Dialog.Portal><Dialog.Overlay className="overlay"/>
   <Dialog.Content className="command-palette" onOpenAutoFocus={e=>{e.preventDefault();search.current?.focus();}} onCloseAutoFocus={e=>{e.preventDefault();const target=previous.current?.isConnected?previous.current:trigger.current;target?.focus();}}>
    <Dialog.Title className="sr-only">Search workspace</Dialog.Title>
    <Dialog.Description className="sr-only">Search project navigation and research evidence. Use arrow keys to move through results.</Dialog.Description>
    <div className="command-input"><Search size={18}/><input ref={search} role="combobox" aria-label="Search projects, environments and evidence" aria-expanded={true} aria-controls="workspace-command-results" aria-activedescendant={items.length?"workspace-command-"+active:undefined} placeholder="Search projects, environments and evidence…" value={query} maxLength={80} onChange={e=>{setQuery(e.target.value);setSelected(0);}} onKeyDown={handleKeys}/><Dialog.Close className="icon-button" aria-label="Close search"><X size={15}/></Dialog.Close></div>
    <div className="command-status" aria-live="polite">{pending?"Searching evidence…":failed?"Some evidence could not be searched":items.length===0?"No matching results":term?items.length+" results":"Navigate"}</div>
    <div className="command-results" id="workspace-command-results" role="listbox" aria-label="Workspace search results">
     {items.map((item,index)=><button key={item.key} id={"workspace-command-"+index} role="option" aria-selected={index===active} tabIndex={-1} onPointerMove={()=>setSelected(index)} onClick={()=>go(item)}><SearchResultIcon detail={item.detail}/><span><strong>{item.label}</strong><small>{item.detail}</small></span><ArrowRight size={14}/></button>)}
    </div>
    <div className="command-footer"><span><kbd><ArrowUp size={12}/></kbd><kbd><ArrowDown size={12}/></kbd> Navigate</span><span><kbd><CornerDownLeft size={12}/></kbd> Open</span><span><kbd>Esc</kbd> Close</span>{failed&&<Link href="/samples/" onClick={()=>changeOpen(false)}>Browse samples</Link>}</div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>;
}
