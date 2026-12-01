"use client";
import type {FormEvent} from "react";
import Link from "next/link";
import {Search} from "lucide-react";
import type {Slug} from "@/lib/contracts";
import {useCollectionProjects} from "@/lib/collection-projects";
import {href, labels} from "@/lib/routing";
import {useUrl} from "@/lib/use-url";

export function SubmitFilters({path,project,children}:{path:string;project?:Slug;children?:React.ReactNode}){
 const projects=useCollectionProjects();
 const selectedProject=project&&projects.includes(project)?project:"";
 const {params,change}=useUrl();
 function filter(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const values=Object.fromEntries(new FormData(e.currentTarget).entries());
  if(String(values.project??"")!==(project??""))
   for(const key of ["env","family","version","dataset","study","seed","difficulty","profile","variant","model","termination"])values[key]="";
  if(String(values.env??"")!==(params.get("env")??"")){
   values.difficulty="";
   values.profile="";
  }
  change({...Object.fromEntries(Object.entries(values).map(([k,v])=>[k,String(v).trim()||null])),page:null});
 }
 return <form className="filters" onSubmit={filter} key={params.toString()}>
 <label>Search<input name="q" type="search" maxLength={80} defaultValue={params.get("q")??""} placeholder="Identifier or title"/></label>
 <label>Project<select key={selectedProject} name="project" defaultValue={selectedProject}><option value="">All projects</option>{projects.map(p=><option key={p} value={p}>{labels[p]}</option>)}</select></label>
 {children}<button className="button" type="submit"><Search size={14}/> Apply filters</button>
 <Link className="button" href={href(path,{project})}>Reset</Link>
 </form>;
}
