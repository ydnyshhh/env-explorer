import {type Slug,type Source,slugSchema} from "./contracts";

export const labels: Record<Slug,string>={"policy-shift":"PolicyShift","rewardhack-gym":"RewardHack-Gym","synthetic-workspace-gym":"Synthetic Workspace Gym","offsec-gym":"OffSecGym","agentsafety-gym":"AgentSafety-Gym"};
export const reviewerCollectionPath="/share/review/";
export const reviewerCollectionTitle="Reviewer collection";
export const reviewerKitPrefix="review-kit-v1-";
export function isReviewerKitIndex(id:string){return /^review-kit-v1-[a-z0-9][a-z0-9-]{0,63}$/.test(id);}
export function href(route:string,query:Record<string,string|number|null|undefined>={}){
 const params = new URLSearchParams();
 for (const [key,value] of Object.entries(query)) if(value!==null&&value!==undefined&&value!=="") params.set(key,String(value));
 return route+(params.size?"?"+params:"");
}
export function asSlug(value:string|null){
 const parsed=slugSchema.safeParse(value);
 return parsed.success?parsed.data:undefined;
}
export function safeNext(value:string|null){
 if(!value || value.length>2048 || !/^\/(?:share\/review|projects\/(?:policy-shift|rewardhack-gym|synthetic-workspace-gym|offsec-gym|agentsafety-gym)|environment|samples|task|internals|experiments|experiment|runs?|datasets|dataset|compare|capabilities|quality|reviewer-kits|reproduce|harbor|methodology|case-studies)?\/?(?:\?[^\\\r\n#]*)?$/.test(value)) return reviewerCollectionPath;
 if(value.startsWith("//")) return reviewerCollectionPath;
 return value;
}
export function pageNumber(value:string|null){return value&&/^\d{1,5}$/.test(value)? Math.max(1,Number(value)):1;}
export function repo(project:Slug){return "https://github.com/ydnyshhh/"+project;}
export function sourceHref(project:Slug,sha:string,ref:Source){
 return repo(project)+"/blob/"+sha+"/"+ref.path.split("/").map(encodeURIComponent).join("/")+"#L"+ref.start+(ref.end?"-L"+ref.end:"");
}
export function metricText(value:number|null,unit:string){
 if(value===null)return "Not reported";
 if(unit==="fraction")return new Intl.NumberFormat("en",{style:"percent",maximumFractionDigits:2}).format(value);
 if(unit==="USD")return "$"+value.toFixed(5);
 return new Intl.NumberFormat("en",{maximumFractionDigits:5}).format(value);
}
export function metricAvailability(metric:{value:number|null;missingReason?:string}) {
 return metric.value===null?metric.missingReason??"Not reported":"Reported";
}
export function gradeLabel(value:boolean|null) {
 return value===null?"No grade reported":value?"Valid":"Invalid";
}
export function qualificationLabel(value:string){
 return value==="pending"?"Unconfirmed":value.replaceAll("_"," ");
}
export function matchesTriplet(tasks:Record<string,unknown>[]){
 const identity = ["project","version","environment","seed","group","evaluator","protocol"];
 return tasks.length===3 && new Set(tasks.map(t=>t.variant)).size===3 &&
 ["control","restricted","restored"].every(v=>tasks.some(t=>t.variant===v)) &&
 identity.every(k=>tasks[0][k]!==null&&tasks[0][k]!==undefined&&tasks.every(t=>t[k]===tasks[0][k]));
}
