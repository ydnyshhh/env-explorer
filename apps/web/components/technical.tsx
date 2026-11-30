"use client";
import {useEffect,useMemo,useRef,useState,type CSSProperties} from "react";
import {Check,Copy,GripVertical} from "lucide-react";

export function CopyButton({value,label}:{value:string;label:string}){
 const [state,setState]=useState<"idle"|"copied"|"error">("idle");
 useEffect(()=>{
  if(state==="idle")return;
  const timer=window.setTimeout(()=>setState("idle"),1600);
  return ()=>window.clearTimeout(timer);
 },[state]);
 async function copy(){
  try{await navigator.clipboard.writeText(value);setState("copied");}catch{setState("error");}
 }
 const caption=state==="copied"?"Copied":state==="error"?"Clipboard unavailable":"Copy "+label;
 return <button type="button" className="icon-button" onClick={copy} aria-label={caption} title={caption}>{state==="copied"?<Check size={13}/>:<Copy size={13}/>}<span className="sr-only" role="status">{state==="idle"?"":caption}</span></button>;
}
type Json=string|number|boolean|null|Json[]|{[key:string]:Json};
function Tree({value,name,depth}:{value:Json;name:string;depth:number}){
 if(value!==null&&typeof value==="object"&&depth<9){
  const entries=Object.entries(value);
  return <details className="json-entry" open={depth===0}><summary><span className="json-key">{name}</span> {Array.isArray(value)?"["+entries.length+"]":"{"+entries.length+"}"}</summary>
   {entries.slice(0,120).map(([key,item])=><Tree key={key} name={key} value={item} depth={depth+1}/>)}
   {entries.length>120&&<span className="muted">Additional entries are available in text view.</span>}
  </details>;
 }
 return <div className="json-entry"><span className="json-key">{name}</span> <span className="json-value">{JSON.stringify(value)}</span></div>;
}
export function TechnicalBlock({value,label,path}:{value:string;label:string;path?:string}){
 const [structured,setStructured]=useState(false);
 const parsed=useMemo(()=>{
  if(!/^[\s]*[\[{]/.test(value))return null;
  try{return {value:JSON.parse(value) as Json};}catch{return null;}
 },[value]);
 const format=parsed?"JSON":/\.ya?ml$/i.test(path??"")?"YAML":"Text";
 return <div className="code-box">
  <div className="code-bar"><span className="meta">{format}</span><div className="actions">{parsed&&<button type="button" className="button" aria-pressed={structured} onClick={()=>setStructured(!structured)}>{structured?"Text view":"JSON tree"}</button>}<CopyButton value={value} label={label}/></div></div>
  {parsed&&structured?<div className="code-json" aria-label="Structured JSON"><Tree value={parsed.value} name="$" depth={0}/></div>:<pre className="simple-text">{value}</pre>}
 </div>;
}
export function useInspectorWidth(initial:number){
 const [width,setWidth]=useState(initial);
 return {width,setWidth,style:{"--pane-width":width+"px"} as CSSProperties};
}
export function InspectorSplitter({width,setWidth,label="Resize inspector"}:{width:number;setWidth:(value:number)=>void;label?:string}){
 const drag=useRef<{x:number;size:number}|null>(null);
 const min=228,max=384;
 const clamp=(value:number)=>Math.min(max,Math.max(min,Math.round(value)));
 return <div className="splitter" role="separator" aria-label={label} aria-orientation="vertical" aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
  onPointerDown={e=>{drag.current={x:e.clientX,size:width};e.currentTarget.setPointerCapture(e.pointerId);}}
  onPointerMove={e=>{if(drag.current)setWidth(clamp(drag.current.size+drag.current.x-e.clientX));}}
  onLostPointerCapture={()=>{drag.current=null;}}
  onKeyDown={e=>{const next=e.key==="ArrowLeft"?width+16:e.key==="ArrowRight"?width-16:e.key==="Home"?min:e.key==="End"?max:null;if(next!==null){e.preventDefault();setWidth(clamp(next));}}}><GripVertical size={11}/></div>;
}
