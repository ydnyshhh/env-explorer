"use client";

import Link from "next/link";
import {ArrowRight,ArrowUpRight} from "lucide-react";
import {harborOverview,harborRecipe,isHarborProject,policyScenarios,policySeeds,policyVariants,rewardGroups,type HarborProject,type HarborRecipe} from "@/lib/harbor";
import {href,labels} from "@/lib/routing";
import {useRecords} from "@/lib/use-records";
import {useUrl} from "@/lib/use-url";
import {Badge,Empty,Facts,Heading,Loading,Panel,Problem} from "./common";
import {TechnicalBlock} from "./technical";
import styles from "./reproduction-guides.module.css";

export function HarborRuns(){
 const {params,change}=useUrl();
 const requested=params.get("project");
 const projects=useRecords("project",{size:8,sort:"title"});
 const available=projects.value?.rows.map(row=>row.slug).filter(isHarborProject)??[];
 const project=available.find(slug=>slug===requested);
 const recipe=project?harborRecipe(project,params):undefined;

 return <>
  <Heading title="Run with Harbor" description="Export synthetic benchmark tasks and run them with the Harbor Framework on your own machine."/>
  {projects.error?<Problem text="Harbor integrations could not be loaded."/>:!projects.value?<Loading/>:
   !available.length||requested!==null&&!project?<Empty title="Harbor integration unavailable" text="Choose a supported project from the Harbor index." back="/harbor/"/>:
   <>
    <div className="actions" role="navigation" aria-label="Harbor projects">
     <Link href="/harbor/" className="button" aria-current={!project?"page":undefined}>All integrations</Link>
     {available.map(slug=><Link key={slug} prefetch={false} href={href("/harbor/",{project:slug})} className={"button"+(project===slug?" primary":"")} aria-current={project===slug?"page":undefined}>{labels[slug]}</Link>)}
    </div>
    {project?recipe?<>
     {project!=="offsec-gym"&&<ScopePicker project={project} recipe={recipe} change={change}/>}
     <RecipeDetails project={project} recipe={recipe}/>
     {project==="offsec-gym"&&<OffSecEvidence/>}
    </>:<Panel title="Harbor selection unavailable"><div className="panel-body">
     <p>Choose a scenario and seed from this adapter’s published catalog.</p>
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

function ScopePicker({project,recipe,change}:{project:Exclude<HarborProject,"offsec-gym">;recipe:HarborRecipe;change:ReturnType<typeof useUrl>["change"]}){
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

function RecipeDetails({project,recipe}:{project:HarborProject;recipe:HarborRecipe}){
 return <>
  <Panel title={recipe.title} aside={<Badge>{recipe.model?"Model evaluation":"Reference check"}</Badge>}>
   <div className="panel-body">
    <p>{recipe.summary}</p>
    {project==="policy-shift"&&<p className="meta">The pinned adapter exports the procedural-v2 development set. Legacy v1 scenarios and recorded studies are available for evidence inspection.</p>}
    <Facts items={[
     ["Requirements","Git, uv, and Docker with Compose in Linux container mode. Use Linux or WSL with Docker integration."],
     ["Runtime","Harbor 0.28.0, Python 3.12, Docker"],
     ["Agent",recipe.model?"Use a Harbor-supported agent and configure its model provider locally.":"Harbor’s Oracle replays the supplied reference solution without an API key."],
     ["Adapter revision",<code key="revision">{recipe.revision.slice(0,12)}</code>],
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
    <li><h3>Check out the adapter</h3><p>Run the steps in the same terminal. The first setup and Docker build may download dependencies and base images.</p>
     <TechnicalBlock label="checkout commands" value={recipe.checkoutCommand}/></li>
    {recipe.prepareCommand&&<li><h3>Build the development dataset</h3><p>Build once and reuse it for other selections. Each scenario and seed has three matched policy variants.</p>
     <TechnicalBlock label="dataset build command" value={recipe.prepareCommand}/></li>}
    <li><h3>Export the task bundle</h3><p>{project==="rewardhack-gym"?(recipe.model?"This export omits the reference solutions.":"This export includes reference solutions for the Oracle check.")+" Use a fresh output path when exporting again.":"Use a fresh output path when exporting again."}</p>
     <TechnicalBlock label="export commands" value={recipe.exportCommand}/></li>
    <li><h3>{recipe.model?"Run the model evaluation":"Run the Oracle check"}</h3>
     {recipe.model&&<p>Set <code>EXPLORER_HARBOR_AGENT</code> and <code>EXPLORER_HARBOR_MODEL</code> in your terminal to your Harbor agent and model IDs. Configure any provider credentials on your own machine.</p>}
     <TechnicalBlock label="Harbor run command" value={recipe.runCommand}/></li>
    <li><h3>Inspect your local results</h3>
     <p>Open the latest job under <code>{recipe.jobsPath}</code>. Its <code>result.json</code> contains the job summary.
      {recipe.verifierReport?<> Open <code>{recipe.verifierReport}</code> in each trial’s verifier logs for the environment’s scores.</>:<> A successful HTTP 200 health request earns reward 1.</>}
     </p></li>
   </ol>
  </Panel>
 </>;
}

function OffSecEvidence(){
 const project="offsec-gym";
 return <Panel title="Published range evidence">
  <div className="panel-body">
   <p>AcmeCloud SaaS and Enterprise Change Control are available for evidence inspection. The published studies describe the range conditions, independent validation and reported outcomes.</p>
   <div className="related">
    <Link className="quiet-link" href={href("/samples/",{project})}>Range examples <ArrowRight size={14}/></Link>
    <Link className="quiet-link" href={href("/dataset/",{project,id:"offsec-study-measurements"})}>Published study measurements <ArrowRight size={14}/></Link>
   </div>
  </div>
 </Panel>;
}
