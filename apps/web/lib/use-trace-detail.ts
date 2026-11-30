"use client";

import {useEffect,useMemo,useState} from "react";
import type {RecordMap} from "./contracts";
import {useResearch} from "./session";
import type {TraceAccess,TraceDetails} from "./trace-detail";

export function useTraceDetail(run:RecordMap["run"]){
 const {source}=useResearch();
 const access=useMemo(()=>source?.traceAccess(run),[source,run]);
 const [attempt,setAttempt]=useState(0);
 const [result,setResult]=useState<{access:TraceAccess;attempt:number;value?:TraceDetails;error?:string}>();
 useEffect(()=>{
  if(!access)return;
  const controller=new AbortController();
  access.load(controller.signal).then(value=>{
   if(!controller.signal.aborted)setResult({access,attempt,value});
  }).catch(()=>{
   if(!controller.signal.aborted)setResult({access,attempt,error:"Unable to load verified event details."});
  });
  return ()=>controller.abort();
 },[access,attempt]);
 return {
  present:!!access,
  ...(access&&access===result?.access&&attempt===result.attempt?result:{}),
  retry:()=>setAttempt(i=>i+1),
 };
}
