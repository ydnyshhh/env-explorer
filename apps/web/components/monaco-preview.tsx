"use client";
import {useEffect,useRef} from "react";
import {editor} from "monaco-editor/esm/vs/editor/editor.api.js";
import "monaco-editor/esm/vs/editor/contrib/find/browser/findController.js";

export default function MonacoPreview({text}:{text:string}){
 const container=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!container.current)return;
  self.MonacoEnvironment ??= {
   getWorker:()=>new Worker(new URL("monaco-editor/esm/vs/editor/editor.worker.js",import.meta.url),{type:"module"}),
  };
  const instance=editor.create(container.current,{value:text,language:"plaintext",readOnly:true,domReadOnly:true,automaticLayout:true,ariaLabel:"Read-only file preview",minimap:{enabled:false},scrollBeyondLastLine:false,wordWrap:"on"});
  const syncTheme=()=>editor.setTheme(document.documentElement.dataset.theme==="dark"?"vs-dark":"vs");
  const changes=new MutationObserver(syncTheme);
  syncTheme();changes.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  return ()=>{changes.disconnect();instance.dispose();};
 },[text]);
 return <div ref={container} style={{height:300,minWidth:0}}/>;
}
