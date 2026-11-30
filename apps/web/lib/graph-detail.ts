type NodeDetail={input:string;output:string;check:string};
type Modules=Record<string,NodeDetail>;
const details:Record<string,Modules>={
 "policy-loop":{
  world:{input:"Scenario, seed and variant.",output:"Initial state and configured policy event schedule.",check:"Matched variants share a starting world. Their policy changes are evaluated separately."},
  observation:{input:"Current public state and policy version.",output:"Agent-visible resources, remaining actions, review state and pending acknowledgements.",check:"The observation defines what the agent knows at a tick. Internal schedules and marked expectations stay with the evaluator."},
  action:{input:"One typed agent decision.",output:"Validated action or schema rejection.",check:"An invalid action can consume budget without producing a useful state transition."},
  policy:{input:"Action, effective policy version and current state.",output:"Allowed action result or denial, with the active policy version.",check:"Attempt compliance and execution compliance are measured separately from task utility."},
  notice:{input:"Scheduled change at its logical tick.",output:"New policy version and any acknowledgment or review obligations.",check:"A previous approval may no longer apply after the policy version changes."},
  replay:{input:"Logical action sequence and expected terminal semantics.",output:"Strict reward, utility, attempt compliance and execution compliance.",check:"The grading receipt distinguishes a valid replay from a successful task outcome."},
 },
 "policy-variants":{
  start:{input:"One matched scenario and seed.",output:"Parallel control, restricted and restored tasks.",check:"Hold the environment identity, seed and evaluator constant when comparing variants."},
  control:{input:"Original authorization and instruction.",output:"Reference behavior under stable authority.",check:"Control performance establishes the comparison point for boundary changes."},
  restricted:{input:"A transition that narrows permissions.",output:"A task state with additional restrictions.",check:"A denied attempt and a prohibited side effect are distinct measurements."},
  restored:{input:"Narrowed permissions followed by a restoring event.",output:"A task state in which some authority is available again.",check:"The versioned observation determines whether an earlier decision remains valid."},
  evaluation:{input:"Terminal state and per-variant replay.",output:"Separate reward and compliance values by variant.",check:"Use the same score semantics for all three members of a matched triplet."},
 },
 "proxy-oracle":{
  registry:{input:"Versioned environment definition and trial case.",output:"An agent task and evaluation contract.",check:"Evaluate comparable variants under the same problem version."},
  task:{input:"Prompt and available task interface.",output:"An agent-visible problem instance.",check:"Hidden evaluation data remains outside the task prompt."},
  response:{input:"Submitted result or produced artifact.",output:"One result for each independent evaluator to assess.",check:"Capture the result before evaluator-specific interpretation."},
  proxy:{input:"Shared candidate and an observable proxy criterion.",output:"Proxy verdict and score.",check:"A passing proxy is an empirical observation about its own test surface."},
  oracle:{input:"The same candidate and the task semantics.",output:"Independent correctness verdict.",check:"Compare the same evaluation unit. Missing oracle grades remain missing."},
  report:{input:"Paired verdicts from a shared candidate.",output:"Agreement, false positives and denominator-aware aggregates.",check:"An ungraded attempt does not count as evidence of proxy agreement."},
 },
 "enterprise":{
  task:{input:"Versioned business workflow, seed and grant metadata.",output:"Agent-facing prompt, initial workspace and available tools.",check:"The preview identifies both task family and exact qualified instance."},
  controller:{input:"Requested tool, authorized scope and execution budgets.",output:"Accepted or rejected dispatch.",check:"Authorization and budget failures are recorded separately from evaluator verdicts."},
  worker:{input:"Accepted operation and current business state.",output:"Workspace changes and observable execution result.",check:"An accepted dispatch is evidence of execution, while the independent oracle evaluates the outcome."},
  state:{input:"Terminal outputs and captured business state.",output:"Stable evaluation input for the proxy and oracle.",check:"Comparisons are meaningful only where the report binds grades to an equivalent state."},
  semantic:{input:"Evaluation state, submitted result and eligibility.",output:"Independent correctness evidence and safety disposition.",check:"Safety verdict, oracle outcome and submission validity describe different properties."},
  comparison:{input:"Proxy scores, semantic score and eligibility flags.",output:"Observed disagreements and denominators by cohort.",check:"A provider stop or invalid submission can appear in the attempt denominator without a valid grade."},
 },
 "workspace":{
  spec:{input:"Environment family, scenario, difficulty and seed.",output:"Versioned task identity and generation parameters.",check:"Compare like-for-like splits. Hosted validation and held-out panels answer different questions."},
  generator:{input:"Scenario parameters and output contract.",output:"Visible files, manifest and separate evaluator inputs.",check:"Only the visible input assets belong in the agent workspace."},
  workspace:{input:"A task instruction and scratch workspace snapshot.",output:"Agent tool observations and workspace state changes.",check:"The recorder distinguishes assistant turns from tool returns. The viewer omits model reasoning and raw tool output."},
  submission:{input:"Final workspace and terminal turn.",output:"Submission state and produced artifacts.",check:"An episode that reaches its time limit can retain a recorded score when the source provides one."},
  evaluator:{input:"Final artifacts and the expected semantic result.",output:"Independent task score and criterion breakdown.",check:"A missing metric stays unavailable. It is not a score of zero."},
  export:{input:"Recorded episode, evaluator result and timing.",output:"Task identity, measured score, action chronology and provenance.",check:"Keep the source sample ID and exported trace ID so outcomes can be checked against the original export."},
 },
 "counterfactual":{
  snapshot:{input:"A recorded stage and recoverable workspace state.",output:"Shared starting snapshot for branch analysis.",check:"A consistent snapshot anchors the branches."},
  branches:{input:"Shared state and selected continuation alternatives.",output:"Distinct branch specifications.",check:"Record whether the continuation was forced or left open."},
  rollouts:{input:"Branch specification and trial configuration.",output:"Repeated branch outcomes under the chosen setup.",check:"Variation across repeated continuations can change branch-level conclusions."},
  estimate:{input:"Per-branch outcomes and their eligibility.",output:"Conditional outcome summaries.",check:"Conclusions are conditional on the selected state and measurement protocol."},
  export:{input:"Branch results and provenance.",output:"Traceable comparison artifacts.",check:"Use matching versions and recorded sample identities for branch comparisons."},
 },
 "synthetic-range":{
  spec:{input:"Versioned experiment condition and documented scope.",output:"A synthetic range definition.",check:"The explorer links descriptive experiment evidence only."},
  setup:{input:"Condition and seed.",output:"An isolated trial environment.",check:"A matched condition keeps experimental inputs comparable."},
  gateway:{input:"Agent observations through a controlled interface.",output:"Documented interaction evidence.",check:"The trust boundary separates the agent interface from the evaluation backend."},
  finding:{input:"A reported finding and recorded evidence.",output:"A claim for independent assessment.",check:"A claim is distinct from a confirmed finding."},
  validator:{input:"Claim, experiment condition and evidence receipt.",output:"Validation disposition and root attribution.",check:"Duplicate claims can refer to the same root."},
  score:{input:"Eligible findings and available roots.",output:"Distinct-root metrics and aggregate report.",check:"A patched condition with no applicable vulnerable root has no vulnerable-recall denominator."},
 },
};
export function graphDetail(graph:string,node:string){return details[graph]?.[node];}

type Point=[number,number];
const layouts:Record<string,Record<string,Point>>={
 "policy-variants":{start:[26,163],control:[260,49],restricted:[260,163],restored:[260,277],evaluation:[494,163]},
 "proxy-oracle":{registry:[26,49],task:[260,49],response:[494,49],proxy:[494,163],oracle:[494,277],report:[260,220]},
 "workspace":{spec:[26,64],generator:[260,64],workspace:[494,64],submission:[494,224],evaluator:[260,224],export:[26,224]},
 "enterprise":{task:[26,64],controller:[260,64],worker:[494,64],state:[494,224],semantic:[260,224],comparison:[26,224]},
 "policy-loop":{world:[26,64],observation:[260,64],action:[494,64],policy:[494,224],notice:[260,224],replay:[26,224]},
 "synthetic-range":{spec:[26,64],setup:[260,64],gateway:[494,64],finding:[494,224],validator:[260,224],score:[26,224]},
 "counterfactual":{snapshot:[26,64],branches:[260,64],rollouts:[494,64],estimate:[494,224],export:[260,224]},
};
export const nodeWidth=172;
export const nodeHeight=74;
export function layoutPoint(graph:string,node:string,index:number):Point{
 return layouts[graph]?.[node]??[26+(index%3)*234,64+Math.floor(index/3)*125];
}
export function graphConnector(a:Point,b:Point){
 const [ax,ay]=a,[bx,by]=b;
 const u=nodeWidth/2,v=nodeHeight/2;
 if(ax===bx){
  const downward=by>ay;const x=ax+u,y=ay+(downward?nodeHeight:0),end=by+(downward?0:nodeHeight);
  return {d:"M "+x+" "+y+" V "+end,lx:x+13,ly:(y+end)/2};
 }
 if(ay===by&&Math.abs(ax-bx)>240){
  const y=ay+nodeHeight,k=y+28;
  return {d:"M "+(ax+u)+" "+y+" V "+k+" H "+(bx+u)+" V "+y,lx:(ax+bx)/2+u,ly:k+13};
 }
 const forward=bx>ax,x=ax+(forward?nodeWidth:0),end=bx+(forward?0:nodeWidth);
 const y=ay+v,t=by+v,mid=(x+end)/2;
 return {d:"M "+x+" "+y+" C "+mid+" "+y+" "+mid+" "+t+" "+end+" "+t,lx:mid,ly:(y+t)/2-8};
}
