import {createServer} from "node:http";
import {createReadStream} from "node:fs";
import {stat,realpath,readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";

const root=resolve(process.env.EXPLORER_STATIC_ROOT??"apps/web/out");
const previewHeaders={};
try{
 const lines=(await readFile(resolve(root,"_headers"),"utf8")).split(/\r?\n/);
 for(const line of lines){
  const rule=/^  (Content-Security-Policy-Report-Only|Permissions-Policy|Referrer-Policy|X-Content-Type-Options|X-Frame-Options): (.+)$/.exec(line);
  if(rule)previewHeaders[rule[1]]=rule[2];
 }
}catch(error){if(error.code!=="ENOENT")throw error;}
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
const port=Number(process.env.EXPLORER_PORT??4173);
const localRoot=resolve(".local");
const evidence=process.argv.includes("--research")?resolve(localRoot,"research-evidence.json"):null;
const traceRoot=resolve(localRoot,"research-traces");
const localHosts=new Set(["127.0.0.1:"+port,"localhost:"+port]);
let traceIndex;
async function activeTrace(digest){
 const snapshot=await realpath(evidence);
 if(!snapshot.startsWith(localRoot+sep))return false;
 const info=await stat(snapshot);
 if(!info.isFile()||info.size>10_000_000)return false;
 const version=info.mtimeMs+":"+info.ctimeMs+":"+info.size;
 if(traceIndex?.version!==version){
  const parsed=JSON.parse(await readFile(snapshot,"utf8"));
  traceIndex={version,digests:new Set(Object.values(parsed.traceBundles??{}))};
 }
 return traceIndex.digests.has(digest);
}
const server=createServer(async(req,res)=>{
 try {
  const p=decodeURIComponent(new URL(req.url??"/","http://localhost").pathname);
  const trace=/^\/__local\/trace\/([0-9a-f]{64})$/.exec(p)?.[1];
  if(p==="/__local/evidence"||trace){
   res.setHeader("Cache-Control","no-store");
   res.setHeader("Cross-Origin-Resource-Policy","same-origin");
   if(!evidence){res.writeHead(404).end();return;}
   if(req.method!=="GET"||!localHosts.has(req.headers.host)||req.headers["sec-fetch-site"]!=="same-origin"){
    res.writeHead(403).end();return;
   }
   if(trace&&!await activeTrace(trace)){res.writeHead(404).end();return;}
   const path=await realpath(trace?resolve(traceRoot,trace+".json"):evidence);
   const scope=trace?traceRoot:localRoot;
   if(!path.startsWith(scope+sep)){res.writeHead(404).end();return;}
   const info=await stat(path);
   if(!info.isFile()||info.size>(trace?2_000_000:10_000_000)){res.writeHead(404).end();return;}
   res.writeHead(200,{"Content-Type":mime[".json"],"Content-Length":info.size,"X-Content-Type-Options":"nosniff"});
   createReadStream(path).on("error",()=>res.destroy()).pipe(res);return;
  }
  let file=resolve(root,"."+p);
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(400).end();return;}
  if((await stat(file)).isDirectory())file=resolve(file,"index.html");
  const fileStat=await stat(file);
  if(!fileStat.isFile())throw new Error("Unavailable");
  res.writeHead(200,{"Content-Type":mime[extname(file)]??"application/octet-stream","Content-Length":fileStat.size,"X-Content-Type-Options":"nosniff",...previewHeaders});
  if(req.method==="HEAD")res.end();else createReadStream(file).pipe(res);
 }catch{res.writeHead(404,{"Content-Type":"text/html; charset=utf-8",...previewHeaders});createReadStream(resolve(root,"404.html")).on("error",()=>res.end("Not found")).pipe(res);}
});
server.listen(port,"127.0.0.1",()=>console.log("Static preview at http://127.0.0.1:"+port+"/"));
