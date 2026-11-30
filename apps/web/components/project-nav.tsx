import Link from "next/link";
import type {Slug} from "@/lib/contracts";
import {href} from "@/lib/routing";

const tabs=[
 ["overview","Overview"],["environments","Environments"],["samples","Samples"],
 ["runs","Runs"],["internals","Internals"],["experiments","Experiments"],["datasets","Datasets"],
] as const;

export function environmentVersionLabel(version:string){
 return version==="policyshift-v1"?"Legacy v1":version==="policyshift-procedural-v2"?"Procedural v2":version;
}

export function ProjectNav({project,selected,env}:{project:Slug;selected:string;env?:string}){
 return <nav className="tabs" aria-label="Project sections">{tabs.map(([id,label])=>{
  const url=id==="overview"||id==="environments"
   ?href("/projects/"+project+"/",{tab:id==="overview"?null:id})
   :href("/"+id+"/",{project,env:id==="internals"||id==="samples"||id==="runs"?env:undefined});
  return <Link prefetch={false} aria-current={selected===id?"page":undefined} key={id} href={url}>{label}</Link>;
 })}</nav>;
}
