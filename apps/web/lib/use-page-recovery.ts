"use client";

import {useEffect,useRef} from "react";
import {useResearch} from "./session";
import {useUrl} from "./use-url";

export function usePageRecovery(count:number|undefined,page:number,size:number,parameter="page"){
 const {change}=useUrl();
 useEffect(()=>{
  if(count===undefined)return;
  const last=Math.max(1,Math.ceil(count/size));
  if(page>last)change({[parameter]:last===1?null:last},true);
 },[count,page,size,parameter,change]);
}

export function useFilterScope(keys:readonly string[]){
 const {source,access,collectionId,session}=useResearch();
 const {params,change}=useUrl();
 const scope=access==="local"?source:access==="authorized"&&collectionId?collectionId+"/"+session?.user.id:null;
 const previous=useRef<typeof scope>(null);
 useEffect(()=>{
  if(!scope)return;
  const before=previous.current;
  previous.current=scope;
  if(!before||before===scope)return;
  const incompatible=keys.filter(key=>params.has(key));
  if(incompatible.length)change(Object.fromEntries(incompatible.map(key=>[key,null])),true);
 },[scope,keys,params,change]);
}
