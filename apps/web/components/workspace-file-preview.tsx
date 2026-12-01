"use client";
import {useState} from "react";
import dynamic from "next/dynamic";
import {FileText} from "lucide-react";
import type {RecordMap} from "@/lib/contracts";
import {Badge,Loading,Panel} from "./common";
import {TechnicalBlock} from "./technical";

const CodePreview=dynamic(()=>import("./monaco-preview"),{ssr:false,loading:Loading});

export function WorkspaceFilePreview({files,demonstration,fileListLabel="Approved files"}:{files:RecordMap["task"]["previews"];demonstration:boolean;fileListLabel?:string}){
 const [path,setPath]=useState<string>();
 const [editor,setEditor]=useState(false);
 const selected=files.find(file=>file.path===path)??files[0];
 if(!selected)return null;
 const shown=new TextEncoder().encode(selected.text).length;
 return <Panel title="Visible workspace files" aside={demonstration?<Badge>Standalone demonstration</Badge>:undefined}>
  <div className="panel-body file-grid">
   <nav className="file-list" aria-label={fileListLabel}>{files.map(file=><button className="button" type="button" key={file.path} aria-pressed={selected.path===file.path}
    onClick={()=>{setPath(file.path);setEditor(false);}}><FileText size={14}/><code>{file.path}</code></button>)}</nav>
   <div className="panel-body">
    <p className="meta">{shown.toLocaleString()} of {selected.bytes.toLocaleString()} bytes available{shown<selected.bytes?" · truncated":""}</p>
    <div><button className="button" type="button" onClick={()=>setEditor(!editor)}>{editor?"Plain text view":"Open searchable editor"}</button></div>
    {editor?<CodePreview text={selected.text}/>:<TechnicalBlock key={selected.path} value={selected.text} label={selected.path} path={selected.path}/>}
   </div>
  </div>
 </Panel>;
}
