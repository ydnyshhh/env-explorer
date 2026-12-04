"use client";
import {Suspense,useEffect,useState} from "react";
import Link from "next/link";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import dynamic from "next/dynamic";
import {Github,Info,LockKeyhole} from "lucide-react";
import {getClient,useResearch} from "@/lib/session";
import {asSlug,href,reviewerCollectionTitle,safeNext} from "@/lib/routing";
import type {Slug} from "@/lib/contracts";
import {Shell} from "./shell";
import {Empty,Heading,Loading,Panel,Problem} from "./common";

const Home=dynamic(()=>import("./catalog").then(m=>m.Home),{loading:Loading});
const ReviewerLanding=dynamic(()=>import("./reviewer-landing").then(m=>m.ReviewerLanding),{loading:Loading});
const CaseStudies=dynamic(()=>import("./case-studies").then(m=>m.CaseStudies),{loading:Loading});
const Project=dynamic(()=>import("./catalog").then(m=>m.Project),{loading:Loading});
const Environment=dynamic(()=>import("./catalog").then(m=>m.Environment),{loading:Loading});
const Internals=dynamic(()=>import("./internals").then(m=>m.Internals),{loading:Loading});
const Samples=dynamic(()=>import("./evidence").then(m=>m.Samples),{loading:Loading});
const TaskDetail=dynamic(()=>import("./evidence").then(m=>m.TaskDetail),{loading:Loading});
const Datasets=dynamic(()=>import("./datasets").then(m=>m.Datasets),{loading:Loading});
const DatasetDetail=dynamic(()=>import("./datasets").then(m=>m.DatasetDetail),{loading:Loading});
const RunBrowser=dynamic(()=>import("./evidence").then(m=>m.RunBrowser),{loading:Loading});
const RunDetail=dynamic(()=>import("./evidence").then(m=>m.RunDetail),{loading:Loading});
const Compare=dynamic(()=>import("./evidence").then(m=>m.Compare),{loading:Loading});
const CapabilityMatrix=dynamic(()=>import("./capability-matrix").then(m=>m.CapabilityMatrix),{loading:Loading});
const QualityExplorer=dynamic(()=>import("./quality-explorer").then(m=>m.QualityExplorer),{loading:Loading});
const ReviewerKits=dynamic(()=>import("./reviewer-kits").then(m=>m.ReviewerKits),{loading:Loading});
const ReproductionGuides=dynamic(()=>import("./reproduction-guides").then(m=>m.ReproductionGuides),{loading:Loading});
const HarborRuns=dynamic(()=>import("./harbor-runs").then(m=>m.HarborRuns),{loading:Loading});
const Experiments=dynamic(()=>import("./studies").then(m=>m.Experiments),{loading:Loading});
const StudyDetail=dynamic(()=>import("./studies").then(m=>m.StudyDetail),{loading:Loading});
type View="home"|"project"|"environment"|"samples"|"task"|"internals"|"experiments"|"experiment"|"runs"|"run"|"datasets"|"dataset"|"compare"|"capabilities"|"quality"|"kits"|"reproduce"|"harbor"|"methodology"|"case-studies"|"share"|"login"|"callback";
const titles:Partial<Record<View,string>>={home:"Index",environment:"Environment",samples:"Samples",task:"Task",internals:"Internals",experiments:"Experiments",experiment:"Study",runs:"Runs",run:"Recorded run",datasets:"Datasets",dataset:"Dataset",compare:"Compare",capabilities:"Capabilities",quality:"Quality reports",kits:"Sample kits",reproduce:"Reproduce locally",harbor:"Run with Harbor",methodology:"Methodology","case-studies":"Case studies",share:reviewerCollectionTitle,login:"Sign in",callback:"Authentication"};
const requestAccess="Send your GitHub username to the collection owner so they can verify your identity and grant access.";
const unavailableLink="Open the original link again or ask the collection owner for a new one.";
export function Screen(props:{view:View;project?:Slug}){
 return <Suspense fallback={<main className="standalone"><Loading/></main>}><PageScreen {...props}/></Suspense>;
}
function PageScreen({view,project:given}:{view:View;project?:Slug}){
 const q=useSearchParams(),path=usePathname(),router=useRouter();
 const {access,session,publicAccess,shareLinkUnavailable}=useResearch();
 const project=given??asSlug(q.get("project"));
 const id=q.get("id");
 const next=safeNext(path+(q.size?"?"+q.toString():""));
 const gated=!["login","callback","methodology"].includes(view);
 const scopedIndex=["capabilities","quality","kits","reproduce","harbor","case-studies"].includes(view);
 const failedShareLink=view==="share"&&shareLinkUnavailable&&access!=="authorized";
 useEffect(()=>{
  if(publicAccess&&["share","login","callback"].includes(view))router.replace("/");
  else if(gated&&access==="anonymous"&&!failedShareLink)router.replace(href("/login/",{next}));
 },[access,failedShareLink,gated,next,publicAccess,router,view]);
 let page;
 if(publicAccess&&["home","share","login","callback"].includes(view))page=<ReviewerLanding/>;
 else if(failedShareLink)page=<Empty title="Reviewer link unavailable" text={unavailableLink}/>;
 else if(access==="loading"&&view!=="methodology")page=<Loading/>;
 else if(access==="error"&&view!=="methodology")page=<Problem text="Collection access could not be verified. Reconnect or reload to try again."/>;
 else if(gated&&access==="anonymous")page=<Loading/>;
 else if(gated&&access==="denied"&&session?.user.is_anonymous)page=<Empty title="Reviewer link unavailable" text={unavailableLink}/>;
 else if(gated&&access==="denied")page=<Empty title="Access has not been granted" text={requestAccess}/>;
 else if(view==="share"&&access==="local")page=<><Heading title={reviewerCollectionTitle} description="Private reviewer entry point"/><Empty title="Hosted reviewer access is unavailable in local mode" text="Use the research index to browse the public source inventory on this device." back="/"/></>;
 else if(!scopedIndex&&q.has("project")&&!project&&gated)page=<Empty title="Entry unavailable" back="/"/>;
 else switch(view){
  case "home":page=<Home/>;break;
  case "share":page=<ReviewerLanding/>;break;
  case "case-studies":page=<CaseStudies project={project}/>;break;
  case "project":page=project?<Project project={project} tab={q.get("tab")==="environments"?"environments":"overview"} family={q.get("family")??undefined}/>:<Empty/>;break;
  case "environment":page=<Environment project={project} keyId={q.get("env")}/>;break;
  case "samples":page=<Samples project={project}/>;break;
  case "task":page=<TaskDetail project={project} id={id}/>;break;
  case "internals":page=<Internals project={project}/>;break;
  case "experiments":page=<Experiments project={project}/>;break;
  case "experiment":page=<StudyDetail project={project} id={id}/>;break;
  case "runs":page=<RunBrowser project={project}/>;break;
  case "run":page=<RunDetail project={project} id={id}/>;break;
  case "datasets":page=<Datasets project={project}/>;break;
  case "dataset":page=<DatasetDetail project={project} id={id}/>;break;
  case "compare":page=<Compare project={project}/>;break;
  case "capabilities":page=<CapabilityMatrix/>;break;
  case "quality":page=<QualityExplorer/>;break;
  case "kits":page=<ReviewerKits/>;break;
  case "reproduce":page=<ReproductionGuides/>;break;
  case "harbor":page=<HarborRuns/>;break;
  case "methodology":page=<Methodology/>;break;
  case "login":page=<Login next={safeNext(q.get("next"))} signedIn={!!session} guest={!!session?.user.is_anonymous} denied={access==="denied"}/>;break;
  case "callback":page=<Callback/>;break;
 }
 return <Shell project={scopedIndex?undefined:project} crumb={titles[view]}>{page}</Shell>;
}
function Login({next,signedIn,guest,denied}:{next:string;signedIn:boolean;guest:boolean;denied:boolean}){
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const db=getClient();
 async function signIn(){
  if(!db)return;
  setBusy(true);setMessage("");
  try{
   sessionStorage.setItem("explorer.oauth.next",next);
   const {error}=await db.auth.signInWithOAuth({provider:"github",options:{redirectTo:window.location.origin+"/auth/callback/"}});
   if(!error)return;
  }catch{
   // Return to the sign-in action if storage or the request is unavailable.
  }
  setMessage("Unable to start GitHub sign-in. Try again or contact the collection owner.");setBusy(false);
 }
 return <><Heading title="Reviewer sign-in" description="Open a reviewer link or sign in with your GitHub account."/><Panel title="Collection access"><div className="panel-body"><LockKeyhole size={21}/>
 {!db?<p>This local build reads the public source catalog. The hosted collection requires a configured Supabase instance.</p>:denied?<p>{guest?unavailableLink:requestAccess}</p>:
  signedIn?<Link className="button" href={next}>Continue to collection</Link>:<><p>GitHub sign-in verifies your identity. The collection owner grants reviewer access separately.</p><div><button disabled={busy} className="button primary" onClick={signIn}><Github size={16}/> {busy?"Opening GitHub…":"Continue with GitHub"}</button></div></>}
 {message&&<Problem text={message}/>}</div></Panel></>;
}
let callbackAttempt:{key:string;promise:Promise<boolean>}|undefined;
function Callback(){
 const q=useSearchParams(),router=useRouter(),code=q.get("code");
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const db=getClient();
  if(!db||!code){setFailed(true);return;}
  if(callbackAttempt?.key!==code) callbackAttempt={key:code,promise:db.auth.exchangeCodeForSession(code).then(({error})=>!error,()=>false)};
  let active=true;
  void callbackAttempt.promise.then(ok=>{
   if(!active)return;
   const next=safeNext(sessionStorage.getItem("explorer.oauth.next"));
   sessionStorage.removeItem("explorer.oauth.next");
   if(ok)router.replace(next);else setFailed(true);
  });
  return ()=>{active=false;};
 },[code,router]);
 return failed?<Empty title="Sign-in could not be completed" text="Start a new sign-in from the browser where you opened the collection." back="/login/"/>:<Loading/>;
}
function Methodology(){
 const {access,publicAccess,loadOffline,clearOffline,offline}=useResearch();
 const [message,setMessage]=useState("");
 return <><Heading title="Methodology" description="How to interpret source provenance, evaluator outcomes and evidence availability."/>
 <div className="overview-grid"><Panel title="Evidence types"><div className="panel-body"><p><strong>Public aggregate</strong> summarizes a documented experiment at its reported denominator.</p><p><strong>Scripted fixture</strong> documents offline qualification by a scripted policy.</p><p><strong>Recorded run</strong> is an individually authorized, source-derived run projection.</p></div></Panel><Panel title="Interpretation"><div className="panel-body"><p>Every source citation points to a repository revision when project metadata is present. Missing evidence is shown explicitly. Metric units, evaluation protocol and eligibility vary by study.</p><p>Architecture walkthroughs explain documented boundaries and use explanatory step timing.</p></div></Panel></div>
 <Panel title="Access boundary"><div className="panel-body"><p>{publicAccess?"The homepage provides public access to this release. Downloaded copies persist on the recipient’s device.":"A valid reviewer link opens the approved collection without GitHub sign-in. The owner can also grant access to a signed-in reviewer. Downloaded copies persist on the recipient’s device."}</p></div></Panel>
 {access==="local"&&<Panel title="Offline review"><div className="panel-body"><div className="notice"><Info size={16}/><p>Open an owner-approved metadata export. The file stays in browser memory for this session.</p></div><label className="field">Approved metadata JSON<input aria-label="Approved metadata JSON" type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{await loadOffline(file);setMessage("Approved metadata loaded for this session.");}catch{setMessage("Could not load the file. Check the versioned offline export format.");}e.target.value="";}}/></label>{message&&<p role="status">{message}</p>}{offline&&<div><button className="button" onClick={()=>{clearOffline();setMessage("Offline metadata cleared.");}}>Clear offline metadata</button></div>}</div></Panel>}</>;
}
