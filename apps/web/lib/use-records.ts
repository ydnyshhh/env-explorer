"use client";
import {useEffect,useState} from "react";
import type {Kind} from "./contracts";
import type {Filters,ResearchDataSource,Result} from "./data";
import {useResearch} from "./session";
type Read<K extends Kind>={value?:Result<K>;error?:string};
export function useRecords<K extends Kind>(kind:K,filters:Filters={},enabled=true):Read<K>{
 const {source}=useResearch();
 const key=JSON.stringify([kind,filters]);
 const [result,setResult]=useState<Read<K>&{source:ResearchDataSource;key:string}>();
 useEffect(()=>{
  if(!source||!enabled)return;
  const abort=new AbortController();
  const [,options]=JSON.parse(key) as [K,Filters];
  source.list(kind,options,abort.signal).then(value=>{
   if(!abort.signal.aborted)setResult({value,source,key});
  }).catch((error:unknown)=>{
   if(!abort.signal.aborted)setResult({error:error instanceof Error?error.message:"Unable to read data.",source,key});
  });
  return ()=>abort.abort();
 },[source,key,kind,enabled]);
 return enabled&&result?.source===source&&result?.key===key?result:{};
}
