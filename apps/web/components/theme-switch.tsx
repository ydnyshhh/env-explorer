"use client";
import {useEffect,useState} from "react";
import {Monitor,Moon,Sun} from "lucide-react";

type Theme="light"|"dark"|"system";
const key="explorer.theme";
function readTheme():Theme{
 try{const value=localStorage.getItem(key);if(value==="light"||value==="dark")return value;}catch{}
 return "system";
}
function applyTheme(theme:Theme){
 document.documentElement.dataset.theme=theme==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):theme;
}
export function ThemeSwitch(){
 const [theme,setTheme]=useState<Theme>("system");
 useEffect(()=>{
  const current=readTheme();setTheme(current);applyTheme(current);
  const media=window.matchMedia("(prefers-color-scheme: dark)");
  const refresh=()=>{const value=readTheme();setTheme(value);applyTheme(value);};
  media.addEventListener("change",refresh);window.addEventListener("storage",refresh);
  return ()=>{media.removeEventListener("change",refresh);window.removeEventListener("storage",refresh);};
 },[]);
 function choose(next:Theme){
  try{localStorage.setItem(key,next);}catch{}
  setTheme(next);applyTheme(next);
 }
 return <div className="theme-control" role="group" aria-label="Display theme">
  {([["system","Use system theme",Monitor],["light","Use light theme",Sun],["dark","Use dark theme",Moon]] as const).map(([value,label,Icon])=><button type="button" key={value} aria-label={label} title={label} aria-pressed={theme===value} onClick={()=>choose(value)}><Icon size={14}/></button>)}
 </div>;
}
