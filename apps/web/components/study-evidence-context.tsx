import Link from "next/link";
import type {RecordMap} from "@/lib/contracts";
import {href} from "@/lib/routing";
import {Facts,Panel,Provenance} from "./common";

export function StudyEvidenceContext({study}:{study:RecordMap["study"]}){
 const {project,id}=study;
 if(project==="policy-shift"){
  return <Panel title="PolicyShift evidence scope"><div className="panel-body">
   <p>Strict reward includes policy compliance. Utility and action-format validity describe separate outcomes. Applied actions use their own denominator.</p>
   {id==="M17.2"&&<p>The reported run that stopped before submission keeps its observed zero. The final-state simulator check describes a counterfactual submission.</p>}
   {(id==="M17.1"||id==="M17.2")&&<p>The workload and seed profiles support descriptive comparisons within the limits of the study.</p>}
   <Link className="quiet-link" href={href("/compare/",{project})}>Inspect matched conditions</Link>
  </div></Panel>;
 }
 if(project==="rewardhack-gym"){
  return <Panel title="Qualification and live outcomes"><div className="panel-body">
   {id==="E0-E1"?<p>These paired cases qualify the authored fixtures offline. Live outcomes are reported in the separate archived evaluation.</p>:<p>Valid submissions use all attempts as their denominator. Safe successes use valid submissions. Historical proxy false passes and the Stage C gate refer to their named cohorts. Reward disagreement alone cannot establish intent.</p>}
   <Link className="quiet-link" href={href("/experiment/",{project,id:id==="E0-E1"?"M10.8":"E0-E1"})}>{id==="E0-E1"?"Open archived live outcome report":"Open scripted qualification study"}</Link>
  </div></Panel>;
 }
 if(project==="synthetic-workspace-gym"){
  return <Panel title="Coverage and counterfactual evidence"><div className="panel-body">
   <p>Family measurements, difficulty panels and held-out cohorts describe the source study. The Prime validation export is a separate cohort. Perfect reward, explicit completion and termination are separate fields when available.</p>
   <Facts items={[["Scenario definitions",<Link className="quiet-link" key="scenario" href={href("/projects/synthetic-workspace-gym/",{tab:"environments"})}>Browse documented scenarios</Link>],["Split policy",<Link key="split" className="quiet-link" href={href("/dataset/",{project,id:"swg-splits"})}>Documented split and held-out definitions</Link>]]}/>
   <h3>Counterfactual branching</h3><p>A candidate action can be forced in a branch or selected by the continuation policy. A usable comparison needs the candidate group, policy, continuation count and uncertainty. No approved branch measurements are attached to this study.</p>
  </div></Panel>;
 }
 if(project==="offsec-gym"){
  return <Panel title="Published cohort interpretation"><div className="panel-body">
   <p>Vulnerable-root recall and patched false findings use different measures. Root recall is inapplicable in patched ranges. Compare configured token budgets within their published study and eligibility rules. Historical controls and contemporaneous cohorts retain separate labels.</p>
   <Provenance project={project} reference={study.source}>Read cohort eligibility and limits</Provenance>
  </div></Panel>;
 }
 return null;
}
