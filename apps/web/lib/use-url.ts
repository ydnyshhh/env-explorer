"use client";

import {usePathname,useRouter,useSearchParams} from "next/navigation";

export function useUrl(){
 const params=useSearchParams(),path=usePathname(),router=useRouter();
 return {params,change:(patch:Record<string,string|number|null>,replace=false)=>{
  const next=new URLSearchParams(params);
  for(const [key,value] of Object.entries(patch)){
   if(value===null||value==="")next.delete(key);
   else next.set(key,String(value));
  }
  router[replace?"replace":"push"](path+(next.size?"?"+next.toString():""),{scroll:false});
 }};
}
