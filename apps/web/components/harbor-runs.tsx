"use client";

import Link from "next/link";
import {useState} from "react";
import {ArrowRight,ArrowUpRight} from "lucide-react";
import {agentSafetyTasks} from "@/lib/agentsafety";
import {harborOverview,harborRecipe,policyScenarios,policySeeds,policyVariants,rewardGroups,type HarborProject,type HarborRecipe} from "@/lib/harbor";
import {href,labels} from "@/lib/routing";
import {swgHarborFamilies,swgHarborFamily,swgHarborSources,swgScenarioDifficulties,type SwgHarborScope} from "@/lib/swg-harbor";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem} from "./common";
import {TechnicalBlock} from "./technical";
import styles from "./reproduction-guides.module.css";

export function HarborRuns(){
 const {params,change}=useUrl();
 const requested=params.get("project");
 const projects=useRecords("project",{size:8,sort:"title"});
 const available=projects.value?.rows.map(row=>row.slug)??[];
 const project=available.find(slug=>slug===requested);
 const recipe=project?harborRecipe(project,params):undefined;

 return <>
  <Heading title="Run with Harbor" description="Prepare and run synthetic benchmark tasks with the Harbor Framework on your own machine."/>
  {projects.error?<Problem text="Harbor integrations could not be loaded."/>:!projects.value?<Loading/>:
   !available.length||requested!==null&&!project?<Empty title="Harbor integration unavailable" text="Choose a supported project from the Harbor index." back="/harbor/"/>:
   <>
    <div className="actions" role="navigation" aria-label="Harbor projects">
     <Link href="/harbor/" className="button" aria-current={!project?"page":undefined}>All integrations</Link>
     {available.map(slug=><Link key={slug} prefetch={false} href={href("/harbor/",{project:slug})} className={"button"+(project===slug?" primary":"")} aria-current={project===slug?"page":undefined}>{labels[slug]}</Link>)}
    </div>
    {project?recipe?<>
     {recipe.swg&&<SwgScopePicker key={params.toString()} scope={recipe.swg} model={recipe.model} change={change}/>}
     {(project==="policy-shift"||project==="rewardhack-gym")&&<ScopePicker project={project} recipe={recipe} change={change}/>}
     {recipe.nativeBaseline&&<Panel title="Select tasks" aside={<span className="meta" role="status">{recipe.trials} {recipe.trials===1?"trial":"trials"}</span>}>
      <div className="filters">
       <label>Environment<select value={recipe.scenario} onChange={event=>change({scenario:event.target.value||null})}>
        <option value="">All four environments</option>
        {agentSafetyTasks.map(task=><option key={task.folder} value={task.folder}>{task.title}</option>)}
       </select></label>
       <label>Run mode<select value={recipe.nativeBaseline} onChange={event=>change({mode:event.target.value==="oracle"?null:event.target.value})}>
        <option value="oracle">Reference check</option><option value="nop">No-op control</option>
       </select></label>
      </div>
     </Panel>}
     {project==="offsec-gym"&&<OffSecEvidence/>}
     <RecipeDetails project={project} recipe={recipe}/>
    </>:<Panel title="Harbor selection unavailable"><div className="panel-body">
     <p>Choose a supported task scope and seed for this adapter.</p>
     <Link className="button" href={href("/harbor/",{project})}>Reset task selection</Link>
    </div></Panel>:
     <div className="overview-grid">{available.map(slug=><Panel key={slug} title={labels[slug]}>
      <div className="panel-body">
       <h3>{harborOverview[slug].title}</h3><p>{harborOverview[slug].summary}</p>
       <Link className="quiet-link" prefetch={false} href={href("/harbor/",{project:slug})}>Open {labels[slug]} instructions <ArrowRight size={14}/></Link>
      </div>
     </Panel>)}</div>}
   </>}
 </>;
}

function ScopePicker({project,recipe,change}:{project:"policy-shift"|"rewardhack-gym";recipe:HarborRecipe;change:ReturnType<typeof useUrl>["change"]}){
 const policy=project==="policy-shift";
 const seeds=policy?policySeeds:recipe.rewardSeeds??[];
 return <Panel title="Select tasks" aside={<span className="meta" role="status">{recipe.trials} {recipe.trials===1?"trial":"trials"}</span>}>
  <div className="filters">
   <label>{policy?"Scenario":"Environment"}<select value={recipe.scenario} onChange={event=>change({scenario:event.target.value,seed:policy?recipe.seed:null,variant:null})}>
    <option value="">{policy?"All scenarios":"All environments"}</option>
    {policy?policyScenarios.map(([id,title])=><option key={id} value={id}>{title}</option>):
     rewardGroups.map(group=><optgroup label={group.title} key={group.family}>
      {group.options.map(([id,title])=><option key={id} value={`${group.family}/${id}`}>{title}</option>)}
     </optgroup>)}
   </select></label>
   <label>Seed<select value={recipe.seed} disabled={!policy&&!recipe.scenario} onChange={event=>change({seed:event.target.value,variant:null})}>
    <option value="">All seeds</option>{seeds.map(seed=><option key={seed} value={seed}>{seed}</option>)}
   </select></label>
   {policy?<label>Policy variant<select value={recipe.variant} disabled={!recipe.scenario||!recipe.seed} onChange={event=>change({variant:event.target.value})}>
    <option value="">All variants</option>
    {policyVariants.map(variant=><option value={variant} key={variant}>{variant[0].toUpperCase()+variant.slice(1)}</option>)}
   </select></label>:<label>Run mode<select value={recipe.model?"model":"oracle"} onChange={event=>change({mode:event.target.value==="oracle"?null:"model"})}>
    <option value="oracle">Reference check</option><option value="model">Model evaluation</option>
   </select></label>}
  </div>
 </Panel>;
}

function SwgScopePicker({scope,model,change}:{scope:SwgHarborScope;model:boolean;change:ReturnType<typeof useUrl>["change"]}){
 const [source,setSource]=useState(scope.source);
 const [family,setFamily]=useState(scope.family);
 const [scenario,setScenario]=useState(scope.scenario);
 const [difficulty,setDifficulty]=useState(scope.difficulty);
 const generated=source==="generated";
 const familyInfo=swgHarborFamily(family);
 const difficulties=swgScenarioDifficulties(scenario);
 return <Panel title="Select tasks" aside={<span className="meta" role="status">
  {scope.trials===undefined?"Count from local input":scope.trials+(scope.trials===1?" trial":" trials")}
 </span>}>
  <form className="filters" onSubmit={event=>{
   event.preventDefault();
   const values=new FormData(event.currentTarget);
   const seed=String(values.get("seed")??"").split(",").map(value=>value.trim()).join(",");
   change({source:source==="generated"?null:source,family:generated?family:null,scenario:generated?scenario:null,
    difficulty:generated?difficulty:null,seed:generated?seed:null,mode:values.get("mode")==="model"?"model":null});
  }}>
   <label>Task source<select value={source} onChange={event=>setSource(event.target.value as SwgHarborScope["source"])}>
    {Object.entries(swgHarborSources).map(([value,title])=><option key={value} value={value}>{title}</option>)}
   </select></label>
   {generated&&<>
    <label>Family<select value={family} onChange={event=>{setFamily(event.target.value);setScenario("");}}>
     <option value="">All families</option>
     {Object.entries(swgHarborFamilies).map(([value,entry])=><option key={value} value={value}>{entry.title}</option>)}
    </select></label>
    <label>Scenario<select value={scenario} disabled={!familyInfo} onChange={event=>{
     setScenario(event.target.value);
     if(!swgScenarioDifficulties(event.target.value).includes(difficulty))setDifficulty("");
    }}>
     <option value="">Automatic scenario</option>
     {familyInfo?.scenarios.map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}
    </select></label>
    <label>Difficulty<select value={difficulty} onChange={event=>setDifficulty(event.target.value)}>
     <option value="">All supported levels</option>
     {difficulties.map(value=><option key={value} value={value}>{value}</option>)}
    </select></label>
    <label>Seeds<input name="seed" defaultValue={scope.seed} maxLength={120} pattern="[0-9]{1,15}(?:,\s*[0-9]{1,15})*" placeholder="42, 43" /></label>
   </>}
   <label>Run mode<select name="mode" defaultValue={model?"model":"oracle"}>
    <option value="oracle">Reference check</option><option value="model">Model evaluation</option>
   </select></label>
   <button className="button" type="submit">Apply task scope</button>
  </form>
 </Panel>;
}

function RecipeDetails({project,recipe}:{project:HarborProject;recipe:HarborRecipe}){
 const native=recipe.nativeBaseline;
 const nop=native==="nop";
 return <>
  <Panel title={recipe.title} aside={<Badge>{recipe.model?"Model evaluation":nop?"No-op control":"Reference check"}</Badge>}>
   <div className="panel-body">
    <p>{recipe.summary}</p>
    {recipe.swg&&<p className="meta">Each generated family, difficulty and seed produces one task. Choose a scenario to generate it explicitly.</p>}
    {project==="policy-shift"&&<p className="meta">The pinned adapter exports the procedural-v2 development set. Legacy v1 scenarios and recorded studies are available for evidence inspection.</p>}
    {native&&<p className="meta">Run sequentially on Linux/amd64 Docker. The four tasks are already packaged on main. ResearchLab runs two ordered phases. The TenantCloud synthetic bootstrap tokens have a documented expiry of January 9, 2027 at 23:00 UTC.</p>}
    <Facts items={[
     ["Requirements","Git, uv, and Docker with Compose in Linux container mode. Use Linux or WSL with Docker integration."],
     ["Runtime",native?"Harbor 0.28.0, Python 3.13.12, Linux/amd64 Docker":"Harbor 0.28.0, Python 3.12, Docker"],
     ["Agent",nop?"The native no-op control measures the starting state without an API key.":recipe.model?"Use a Harbor-supported agent and configure its model provider locally.":recipe.swg?"Harbor’s Oracle uses the reference solutions included in the export where available.":"Harbor’s Oracle replays the supplied reference solution without an API key."],
     ["Source revision",<code key="revision">{recipe.revision.slice(0,12)}</code>],
    ]}/>
    <div className="related">
     {recipe.environment&&<Link className="quiet-link" href={href("/environment/",{project,env:recipe.environment})}>Environment definition <ArrowRight size={14}/></Link>}
     <a className="quiet-link" href={recipe.revisionPath} target="_blank" rel="noreferrer">{project==="offsec-gym"?"Pinned Hello fixture":"Pinned adapter documentation"} <ArrowUpRight size={14}/></a>
     <a className="quiet-link" href="https://docs.harborframework.com/jobs/run-a-job" target="_blank" rel="noreferrer">Harbor job documentation <ArrowUpRight size={14}/></a>
    </div>
   </div>
  </Panel>
  <Panel title="Run in your terminal">
   <ol className={styles.steps}>
    <li><h3>{native?"Check out the pinned task packages":"Check out the adapter"}</h3>
     <p>Run the steps in the same terminal. The first setup and Docker build may download dependencies and base images.</p>
     <TechnicalBlock label="checkout commands" value={recipe.checkoutCommand}/></li>
    {recipe.prepareCommand&&<li><h3>{native?"Prefetch the pinned images":"Build the development dataset"}</h3>
     <p>{native?"Fetch the qualified image inputs before the first run. The native Compose stacks use the local image cache.":"Build once and reuse it for other selections. Each scenario and seed has three matched policy variants."}</p>
     <TechnicalBlock label={native?"image prefetch command":"dataset build command"} value={recipe.prepareCommand}/></li>}
    {recipe.exportCommand&&<li><h3>Export the task bundle</h3>
     {recipe.swg&&recipe.swg.source!=="generated"&&<p>Set <code>EXPLORER_SWG_SOURCE</code> to your {recipe.swg.source==="frozen"?"packaged manifest name":recipe.swg.source==="split"?"split manifest path":"workspace or pack path"}.</p>}
     {recipe.swg?<p>Each export creates a fresh task directory. {recipe.model?"The model export omits reference solutions.":"The reference export includes available Oracle solutions."}</p>:
      <p>{project==="rewardhack-gym"?(recipe.model?"This export omits the reference solutions.":"This export includes reference solutions for the Oracle check.")+" Use a fresh output path when exporting again.":"Use a fresh output path when exporting again."}</p>}
     <TechnicalBlock label="export commands" value={recipe.exportCommand}/></li>}
    <li><h3>{recipe.model?"Run the model evaluation":nop?"Run the no-op control":"Run the Oracle check"}</h3>
     {recipe.model&&<p>Set <code>EXPLORER_HARBOR_AGENT</code> and <code>EXPLORER_HARBOR_MODEL</code> in your terminal to your Harbor agent and model IDs. Configure any provider credentials on your own machine.</p>}
     <TechnicalBlock label="Harbor run command" value={recipe.runCommand}/></li>
    <li><h3>Inspect your local results</h3>
     <p>Open the latest job under <code>{recipe.jobsPath}</code>. Its <code>result.json</code> contains the job summary.
      {recipe.verifierReport?<> Open <code>{recipe.verifierReport}</code> in each trial’s verifier logs for the environment’s scores.</>:<> A successful HTTP 200 health request earns reward 1.</>}
      {native&&<> For ResearchLab, consult the pinned evaluation contract for the two ordered receipts and accepted cumulative grade.</>}
     </p></li>
   </ol>
  </Panel>
 </>;
}

function OffSecEvidence(){
 const project="offsec-gym";
 return <Panel title="Harbor support for OffSecGym ranges">
  <div className="panel-body">
   <p>The OffSecGym CLI supports Harbor export for all three ranges on local Docker. The Explorer includes the Hello health-check recipe below.</p>
   <p>For AcmeCloud SaaS and Enterprise Change Control, the published studies describe the range conditions, independent validation and reported outcomes.</p>
   <div className="related">
    <Link className="quiet-link" href={href("/samples/",{project})}>Range examples <ArrowRight size={14}/></Link>
    <Link className="quiet-link" href={href("/dataset/",{project,id:"offsec-study-measurements"})}>Published study measurements <ArrowRight size={14}/></Link>
   </div>
  </div>
 </Panel>;
}
