"use client";
import type {ReactNode} from "react";
import {useEffect,useState} from "react";
import Link from "next/link";
import {usePathname,useRouter} from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {Activity,Archive,BookOpen,Box,ChevronDown,ChevronRight,Database,FlaskConical,FolderCode,Github,Grid2X2,Menu,Network,PanelLeft,Scale,ShieldCheck,Terminal,X} from "lucide-react";
import {slugs,type Slug} from "@/lib/contracts";
import {CollectionProjects} from "@/lib/collection-projects";
import {hosted} from "@/lib/data";
import {labels,href,repo,reviewerCollectionPath,reviewerCollectionTitle} from "@/lib/routing";
import {getClient,useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {CommandPalette} from "./command-palette";
import {ThemeSwitch} from "./theme-switch";

export const title=process.env.NEXT_PUBLIC_EXPLORER_TITLE||"Environment Explorer";
export const icons={ "policy-shift":ShieldCheck,"rewardhack-gym":Scale,"synthetic-workspace-gym":FolderCode,"offsec-gym":Network,"agentsafety-gym":ShieldCheck };
const pages=[["/case-studies/","Case studies",BookOpen],["/capabilities/","Capabilities",Scale],["/samples/","Samples",Archive],["/runs/","Runs",Activity],["/internals/","Internals",Network],["/experiments/","Experiments",FlaskConical],["/datasets/","Datasets",Database],["/quality/","Quality reports",ShieldCheck],["/reviewer-kits/","Sample kits",Archive],["/reproduce/","Reproduce locally",BookOpen],["/harbor/","Run with Harbor",Terminal],["/methodology/","Methodology",BookOpen]] as const;
type Groups=Partial<Record<Slug,boolean>>;
const storeKey="explorer.navigation";
function Navigation({project,groups,toggleGroup,close,scope,visibleProjects}:{project?:Slug;groups:Groups;toggleGroup:(slug:Slug,open:boolean)=>void;close?:()=>void;scope:string;visibleProjects:readonly Slug[]}){
 const path=usePathname();
 const expanded=visibleProjects.filter(slug=>groups[slug]??project===slug);
 const {value}=useRecords("environment",{size:100},expanded.length>0);
 return <nav className="navigation" aria-label="Main navigation">
  <Link className={path==="/"?"nav-link active":"nav-link"} aria-current={path==="/"?"page":undefined} aria-label="Research index" title="Research index" href="/" onClick={close}><Grid2X2 size={16}/><span>Research index</span></Link>
  {visibleProjects.length>0&&<p className="nav-heading">Projects</p>}
  {visibleProjects.map(slug=>{
   const Icon=icons[slug];
   const open=expanded.includes(slug);
   const families=new Map(value?.rows.filter(x=>x.project===slug).map(x=>[x.family,x.family.split("/").at(-1)!.replace(/[_-]/g," ")]));
   const groupId=scope+"-project-"+slug;
   return <div key={slug}>
    <div className={project===slug?"project-nav-current project-nav-group":"project-nav-group"}>
     <Link prefetch={false} className="nav-link project-nav" aria-label={labels[slug]} title={labels[slug]} aria-current={path==="/projects/"+slug+"/"?"page":undefined} href={"/projects/"+slug+"/"} onClick={close}><Icon size={16}/><span>{labels[slug]}</span></Link>
     <button type="button" className="nav-expander" aria-label={(open?"Collapse ":"Expand ")+labels[slug]} aria-expanded={open} aria-controls={groupId} onClick={()=>toggleGroup(slug,!open)}>{open?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button>
    </div>
    <div className="nested" id={groupId} hidden={!open}>{[...families].map(([id,label])=><Link prefetch={false} key={id} onClick={close} href={href("/projects/"+slug+"/",{tab:"environments",family:id})}>{label}</Link>)}</div>
   </div>;
  })}
  <p className="nav-heading">Evidence</p>
  {pages.map(([url,label,Icon])=><Link prefetch={false} key={url} className={path===url?"nav-link active":"nav-link"} aria-current={path===url?"page":undefined} aria-label={label} title={label} href={url} onClick={close}><Icon size={16}/><span>{label}</span></Link>)}
 </nav>;
}
function Brand(){return <Link href="/" className="brand" aria-label={title} title={title}><span><Box size={18}/></span><strong>{title}</strong></Link>;}
export function Shell({project,crumb,children}:{project?:Slug;crumb?:string;children:ReactNode}){
 const [drawer,setDrawer]=useState(false),[account,setAccount]=useState(false);
 const [collapsed,setCollapsed]=useState(false),[groups,setGroups]=useState<Groups>({});
 const router=useRouter();
 const {access,session,publicAccess,offline,localResearch}=useResearch();
 const scoped=useRecords("project",{size:100},hosted&&access==="authorized");
 const visibleProjects=hosted?slugs.filter(slug=>scoped.value?.rows.some(item=>item.slug===slug)):slugs;
 const visibleProject=project&&visibleProjects.includes(project)?project:undefined;
 useEffect(()=>{
  try{
   const raw=JSON.parse(localStorage.getItem(storeKey)??"{}");
   if(typeof raw?.collapsed==="boolean")setCollapsed(raw.collapsed);
   setGroups(Object.fromEntries(slugs.filter(slug=>typeof raw?.groups?.[slug]==="boolean").map(slug=>[slug,raw.groups[slug]])));
  }catch{}
 },[]);
 function save(nextCollapsed:boolean,nextGroups:Groups){
  setCollapsed(nextCollapsed);setGroups(nextGroups);
  try{localStorage.setItem(storeKey,JSON.stringify({collapsed:nextCollapsed,groups:nextGroups}));}catch{}
 }
 const navigation={project,groups,visibleProjects,toggleGroup:(slug:Slug,open:boolean)=>save(collapsed,{...groups,[slug]:open})};
 const scope=publicAccess?"Public research release":offline?"Offline review data":localResearch?"Local evidence connected":access==="local"?"Public source index":"Reviewer access";
 const showAccount=!publicAccess&&access!=="loading"&&access!=="error";
 return <CollectionProjects.Provider value={visibleProjects}><div className={collapsed?"shell is-collapsed":"shell"}>
  <a className="skip" href="#main">Skip to content</a>
  <header className="topbar">
   <Dialog.Root open={drawer} onOpenChange={setDrawer}><Dialog.Trigger asChild><button className="icon-button mobile-menu" aria-label="Open navigation"><Menu size={18}/></button></Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="overlay"/><Dialog.Content className="drawer"><Dialog.Title className="sr-only">Navigation</Dialog.Title><Dialog.Description className="sr-only">Projects and evidence routes</Dialog.Description><div className="drawer-head"><Brand/><Dialog.Close className="icon-button" aria-label="Close navigation"><X size={18}/></Dialog.Close></div><Navigation {...navigation} scope="drawer" close={()=>setDrawer(false)}/>{!publicAccess&&<Link className="nav-link" href={reviewerCollectionPath} onClick={()=>setDrawer(false)}><ShieldCheck size={16}/>{reviewerCollectionTitle}</Link>}</Dialog.Content></Dialog.Portal></Dialog.Root>
   <div className="top-identity"><Brand/><button type="button" className="icon-button sidebar-toggle" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} aria-expanded={!collapsed} aria-controls="workspace-sidebar" title={collapsed?"Expand sidebar":"Collapse sidebar"} onClick={()=>save(!collapsed,groups)}><PanelLeft size={16}/></button></div>
   <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Research</Link>{project&&<><ChevronRight size={13}/>{visibleProject?<Link href={"/projects/"+project+"/"}>{labels[project]}</Link>:<span>{labels[project]}</span>}</>}{crumb&&<><ChevronRight size={13}/><span aria-current="page">{crumb}</span></>}</nav>
   <div className="top-utilities"><CommandPalette project={visibleProject} visibleProjects={visibleProjects}/>
    <Link className="icon-button desktop-only" href="/methodology/" aria-label="Documentation" title="Documentation"><BookOpen size={16}/></Link>
    <a className="icon-button desktop-only" href={project?repo(project):"https://github.com/ydnyshhh"} target="_blank" rel="noreferrer" aria-label={project?"Project on GitHub":"Project repositories on GitHub"} title="GitHub"><Github size={16}/></a>
    <ThemeSwitch/>
    {showAccount&&<div className="account"><button className="button account-button" onClick={()=>setAccount(!account)} aria-label={session?"Account":access==="local"?"Local mode":"Access"} aria-expanded={account}><span className="avatar">{session?.user.email?.[0]?.toUpperCase()??(access==="local"?"L":"R")}</span><span className="desktop-only">{session?"Account":access==="local"?"Local mode":"Access"}</span><ChevronDown size={12}/></button>
     {account&&<div className="menu-panel"><div className="muted">{session?.user.is_anonymous?"Reviewer link access":session?.user.email??scope}</div>{session?<button className="button" onClick={async()=>{setAccount(false);await getClient()?.auth.signOut({scope:"local"});router.replace("/login/");}}>Sign out</button>:<Link className="button" href={access==="local"?"/methodology/":"/login/"} onClick={()=>setAccount(false)}>{access==="local"?"Data provenance":"Sign in"}</Link>}</div>}</div>}
   </div>
  </header>
  <aside className="sidebar" id="workspace-sidebar"><Navigation {...navigation} scope="sidebar"/><div className="sidebar-footer">
   {!publicAccess&&<Link className="nav-link" href={reviewerCollectionPath} aria-label={reviewerCollectionTitle} title={reviewerCollectionTitle}><ShieldCheck size={16}/><span>{reviewerCollectionTitle}</span></Link>}
   <span className="scope-status" title={scope}><i className={localResearch?"signal connected":"signal"}/><span>{scope}</span></span>
  </div></aside>
  <main className="content workspace" id="main" tabIndex={-1}>{children}</main>
 </div></CollectionProjects.Provider>;
}
