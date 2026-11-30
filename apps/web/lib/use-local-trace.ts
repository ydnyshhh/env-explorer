"use client";

import {useEffect,useState} from "react";
import {localTrace,type LocalTrace,type Slug} from "./contracts";
import {LocalDataSource} from "./data";
import {useResearch} from "./session";

export function useLocalTrace(project:Slug,run:string){
 const {source}=useResearch();
 const digest=source instanceof LocalDataSource?source.traceBundle(project,run):undefined;
 const [result,setResult]=useState<{digest:string;value?:LocalTrace;error?:string}>();
 useEffect(()=>{
  if(!digest)return;
  const controller=new AbortController();
  async function read(){
   const response=await fetch("/__local/trace/"+digest,{cache:"no-store",signal:controller.signal});
   if(!response.ok)throw new Error("The selected run's local trace file could not be opened.");
   const bytes=await response.arrayBuffer();
   const actual=await crypto.subtle.digest("SHA-256",bytes);
   if(Array.from(new Uint8Array(actual),value=>value.toString(16).padStart(2,"0")).join("")!==digest){
    throw new Error("The local trace file does not match its recorded digest.");
   }
   const value=localTrace.parse(JSON.parse(new TextDecoder().decode(bytes)));
   if(value.project!==project||value.run!==run)throw new Error("The local trace belongs to a different run.");
   if(!controller.signal.aborted)setResult({digest:digest!,value});
  }
  read().catch(()=>{
   if(!controller.signal.aborted)setResult({digest,error:"Unable to load verified event details. Reload the local preview to retry."});
  });
  return ()=>controller.abort();
 },[project,run,digest]);
 return {present:!!digest,...(digest&&digest===result?.digest?result:{})};
}
