"use client";
import {createClient,type Session,type SupabaseClient} from "@supabase/supabase-js";
import {createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {hosted,LocalDataSource,SupabaseResearchDataSource,type ResearchDataSource} from "./data";
import {reviewerCollectionPath} from "./routing";

let client:SupabaseClient|undefined;
let publicClient:SupabaseClient|undefined;
export function getClient(){
 if(!hosted)return undefined;
 return client??=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{flowType:"pkce",detectSessionInUrl:false}});
}
function getPublicClient(){
 if(!hosted)return undefined;
 return publicClient??=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
  accessToken:async()=>null,
 });
}
type Access="loading"|"local"|"anonymous"|"denied"|"authorized"|"error";
type CollectionScope={id:string;revision:number;reviewer:string};
type PublicScope={id:string;revision:number};
const Context=createContext<{access:Access;session:Session|null;source:ResearchDataSource|null;collectionId?:string;publicAccess:boolean;shareLinkUnavailable:boolean;offline:boolean;localResearch:boolean;localError:boolean;loadOffline:(file:File)=>Promise<void>;clearOffline:()=>void}>({access:"loading",session:null,source:null,publicAccess:false,shareLinkUnavailable:false,offline:false,localResearch:false,localError:false,loadOffline:async()=>{},clearOffline:()=>{}});
export const useResearch=()=>useContext(Context);

function usePublicCollection(){
 const [state,setState]=useState<{scope?:PublicScope;failed?:boolean}>();
 useEffect(()=>{
  const db=getPublicClient();
  if(!db)return;
  let active=true;
  let request:AbortController|undefined;
  const refresh=()=>{
   request?.abort();
   const next=new AbortController();
   request=next;
   const timeout=window.setTimeout(()=>next.abort(),12000);
   const query=db.from("collections").select("id,evidence_revision").eq("slug","arim-labs").abortSignal(next.signal).maybeSingle();
   void Promise.resolve(query)
    .then(({data,error})=>{
     if(!active||request!==next)return;
     if(error?.code==="42501"){setState({});return;} // Older gated targets deny this table to anon.
     if(error||data&&!Number.isSafeInteger(data.evidence_revision)){setState({failed:true});return;}
     setState(data?{scope:{id:data.id,revision:data.evidence_revision}}:{});
    },()=>{if(active&&request===next)setState({failed:true});}).finally(()=>window.clearTimeout(timeout));
  };
  const onVisible=()=>{if(document.visibilityState==="visible")refresh();};
  refresh();
  const interval=window.setInterval(onVisible,30000);
  window.addEventListener("online",refresh);
  document.addEventListener("visibilitychange",onVisible);
  return ()=>{
   active=false;
   request?.abort();
   window.clearInterval(interval);
   window.removeEventListener("online",refresh);
   document.removeEventListener("visibilitychange",onVisible);
  };
 },[]);
 return state;
}

async function redeemShareLink(db:SupabaseClient,token:string){
 if(!/^[a-f0-9]{64}$/.test(token))return false;
 const existing=await db.auth.getSession();
 if(existing.error)return false;
 if(!existing.data.session){
  const guest=await db.auth.signInAnonymously();
  if(guest.error||!guest.data.session)return false;
 }
 const {data,error}=await db.rpc("explorer_redeem_reviewer_link",{link_token:token});
 return !error&&data===true;
}

export function ResearchProvider({children}:{children:ReactNode}){
 const publicState=usePublicCollection();
 const publicScope=publicState?.scope;
 const checkMember=!hosted||!!publicState&&!publicScope&&!publicState.failed;
 const [session,setSession]=useState<Session|null>(null);
 const [access,setAccess]=useState<Access>("loading");
 const [scope,setScope]=useState<CollectionScope|null>(null);
 const [local,setLocal]=useState<LocalDataSource|null>(null);
 const [offline,setOffline]=useState<LocalDataSource|null>(null);
 const [localResearch,setLocalResearch]=useState(false);
 const [localError,setLocalError]=useState(false);
 const [shareLinkUnavailable,setShareLinkUnavailable]=useState(false);
 const linkAttempt=useRef<Promise<boolean>|null>(null);
 useEffect(()=>{
  if(!checkMember){
   setScope(null);
   setSession(null);
   setAccess("loading");
   return;
  }
  let current=true;
  let sequence=0;
  const db=getClient();
  if(!db){
   if(process.env.NEXT_PUBLIC_EXPLORER_MODE!=="hosted"){
    const abort=new AbortController();
    Promise.all([import("./public-catalog.json"),import("./agentsafety-main-evidence.json")]).then(async([catalog,samples])=>{
     const base=LocalDataSource.fromResearch(samples.default,LocalDataSource.fromCatalog(catalog.default));
     let selected=base;
     try{
      const response=await fetch("/__local/evidence",{signal:abort.signal,cache:"no-store"});
      if(response.ok){selected=LocalDataSource.fromResearch(await response.json(),base);if(current)setLocalResearch(true);}
      else if(response.status!==404){if(current)setLocalError(true);}
     }catch{if(current)setLocalError(true);}
     if(current){setLocal(selected);setAccess("local");}
    }).catch(()=>{if(current)setAccess("error");});
    return ()=>{current=false;abort.abort();};
   }else setAccess("error");
   return ()=>{current=false;};
  }
  let userId:string|undefined;
  let membershipRequest:AbortController|undefined;
  const disconnected=()=>{
   if(!current||!userId)return;
   sequence++;
   membershipRequest?.abort();
   setScope(null);
   setAccess("error");
  };
  const refresh=async (next:Session|null,force=false)=>{
   if(!current)return;
   const changed=userId!==next?.user.id;
   if(!force&&!changed&&next)return;
   userId=next?.user.id;
   const request=++sequence;
   membershipRequest?.abort();
   setSession(next);
   if(changed||!next)setScope(null);
   if(!next){setAccess("anonymous");return;}
   if(changed)setAccess("loading");
   const abort=new AbortController();
   membershipRequest=abort;
   try{
    const {data,error}=await db.from("collections").select("id,evidence_revision").eq("slug","arim-labs").abortSignal(abort.signal).maybeSingle();
    if(!current||request!==sequence)return;
    if(error||(data&&!Number.isSafeInteger(data.evidence_revision))){disconnected();return;}
    setScope(data?{id:data.id,revision:data.evidence_revision,reviewer:next.user.id}:null);
    setAccess(data?"authorized":"denied");
   }catch{
    if(current&&request===sequence)disconnected();
   }
  };
  let redeeming=false;
  const openShareLink=()=>{
   const {pathname,search,hash}=window.location;
   if(pathname===reviewerCollectionPath&&hash.startsWith("#access=")){
    window.history.replaceState(window.history.state,"",pathname+search);
    linkAttempt.current=redeemShareLink(db,hash.slice("#access=".length)).catch(()=>false);
   }
   const attempt=linkAttempt.current;
   if(!attempt)return;
   redeeming=true;
   sequence++;
   membershipRequest?.abort();
   setScope(null);
   setAccess("loading");
   setShareLinkUnavailable(false);
   void attempt.then(async accepted=>{
    const next=await db.auth.getSession().catch(()=>null);
    if(!current||linkAttempt.current!==attempt)return;
    linkAttempt.current=null;
    redeeming=false;
    setShareLinkUnavailable(!accepted);
    await refresh(next?.data.session??null,true);
   });
  };
  openShareLink();
  window.addEventListener("hashchange",openShareLink);
  const {data:{subscription}}=db.auth.onAuthStateChange((_event,next)=>{
   if(!redeeming)setTimeout(()=>{if(!redeeming)void refresh(next);},0);
  });
  const check=()=>{
   if(redeeming||document.visibilityState!=="visible")return;
   const checkSequence=sequence;
   void db.auth.getSession().then(({data,error})=>{
    if(!current||checkSequence!==sequence)return;
    if(error){disconnected();return;}
    return refresh(data.session,true);
   }).catch(()=>{if(current&&checkSequence===sequence)disconnected();});
  };
  const interval=window.setInterval(check,30000);
  window.addEventListener("focus",check);
  window.addEventListener("online",check);
  window.addEventListener("offline",disconnected);
  document.addEventListener("visibilitychange",check);
  return ()=>{
   current=false;membershipRequest?.abort();subscription.unsubscribe();window.clearInterval(interval);
   window.removeEventListener("hashchange",openShareLink);
   window.removeEventListener("focus",check);window.removeEventListener("online",check);window.removeEventListener("offline",disconnected);
   document.removeEventListener("visibilitychange",check);
  };
 },[checkMember]);
 const collection=scope?.id,releaseRevision=scope?.revision,reviewer=scope?.reviewer;
 const publicId=publicScope?.id,publicRevision=publicScope?.revision;
 const source=useMemo(()=>{
  if(publicId&&Number.isSafeInteger(publicRevision)){
   const db=getPublicClient();
   return db?new SupabaseResearchDataSource(db,publicId):null;
  }
  if(!checkMember)return null;
  const db=getClient();
  if(!db)return offline??local;
  return collection&&reviewer&&Number.isSafeInteger(releaseRevision)
   ?new SupabaseResearchDataSource(db,collection):null;
 },[publicId,publicRevision,checkMember,collection,releaseRevision,reviewer,offline,local]);
 const mode:Access=publicId?"authorized":publicState?.failed?"error":checkMember?access:"loading";
 const value={access:mode,publicAccess:!!publicId,session:checkMember?session:null,source,collectionId:publicId??collection,shareLinkUnavailable:checkMember&&shareLinkUnavailable,localResearch,localError,offline:!!offline,clearOffline:()=>setOffline(null),loadOffline:async(file:File)=>{
  if(hosted||!local)throw new Error("Offline loading is available only in the local build.");
  if(file.size>10_000_000)throw new Error("Offline metadata exceeds the 10 MB browser limit.");
  setOffline(LocalDataSource.fromFile(JSON.parse(await file.text()),local));
 }};
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
