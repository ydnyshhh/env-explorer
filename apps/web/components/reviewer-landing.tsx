"use client";

import Link from "next/link";
import {ArrowRight,Box,Database,FlaskConical,Layers3} from "lucide-react";
import {slugs} from "@/lib/contracts";
import {reviewerCollectionTitle} from "@/lib/routing";
import {useResearch} from "@/lib/session";
import {useRecords} from "@/lib/use-records";
import {Empty,Heading,Loading,Panel,Problem} from "./common";
import styles from "./reviewer-landing.module.css";

const reviewPath=[
 {title:"Compare environment capabilities",description:"See which environments support seeded variation, stateful tools and independent evaluation.",url:"/capabilities/"},
 {title:"Follow a case study",description:"Connect a research question to the task or study, recorded evidence and what the outcome establishes.",url:"/case-studies/"},
 {title:"Inspect quality evidence",description:"Review evaluation methods, tested populations, qualification results and limits.",url:"/quality/"},
 {title:"Download a sample kit",description:"Inspect the approved archive contents and their source and checksum receipts.",url:"/reviewer-kits/"},
];

export function ReviewerLanding(){
 const {publicAccess}=useResearch();
 const projects=useRecords("project",{size:slugs.length});
 const definitions=useRecords("environment",{size:1});
 const studies=useRecords("study",{size:1});
 const datasets=useRecords("dataset",{size:1});
 const cards=[
  [projects.value?.count,"Projects",Layers3,"#reviewer-projects"],
  [definitions.value?.count,"Environment definitions",Box,"#reviewer-projects"],
  [studies.value?.count,"Studies",FlaskConical,"/experiments/"],
  [datasets.value?.count,"Dataset profiles",Database,"/datasets/"],
 ] as const;
 const metrics=[projects,definitions,studies,datasets];
 const ordered=slugs.flatMap(slug=>projects.value?.rows.filter(project=>project.slug===slug)??[]);
 return <>
  <section className={styles.intro}>
   <Heading title={publicAccess?"Environment Explorer":reviewerCollectionTitle} eyebrow={publicAccess?"Research collection":"Environment Explorer"}
    description="Research for RL environment engineers and evaluators. Inspect synthetic environments, independent scoring methods, recorded agent executions and approved task samples."/>
   <div className="actions">
    <Link className="button primary" href="/case-studies/">Explore the case studies <ArrowRight size={14}/></Link>
    <Link className="button" href="/harbor/">Run with Harbor <ArrowRight size={14}/></Link>
   </div>
   <p className="meta">Production reviewer walkthrough verified <time dateTime="2026-12-01">December 1, 2026</time>.</p>
  </section>
  {metrics.some(metric=>metric.error)?<Problem text="Collection totals could not be loaded."/>:
   metrics.some(metric=>!metric.value)?<Loading/>:
   <div className="summary" aria-label="Collection summary">{cards.map(([count,label,Icon,url])=><Link href={url} key={label}>
    <div><Icon size={15}/><span>{label}</span></div><strong>{count?.toLocaleString()}</strong>
   </Link>)}</div>}
  <section aria-labelledby="reviewer-path">
   <div className="section-heading"><div><h2 id="reviewer-path">Suggested review path</h2><p className="meta">About 10 minutes</p></div></div>
   <div className="research-start">{reviewPath.map(item=><Link key={item.url} prefetch={false} href={item.url}>
    <div><h3>{item.title}</h3><p>{item.description}</p></div><ArrowRight size={15}/>
   </Link>)}</div>
  </section>
  <section id="reviewer-projects" aria-labelledby="reviewer-projects-heading">
   <div className="section-heading"><h2 id="reviewer-projects-heading">Research projects</h2>
    <Link className="quiet-link" href="/reproduce/">Reproduction guides <ArrowRight size={14}/></Link>
   </div>
   {projects.error?<Problem text="The active project list could not be read."/>:!projects.value?<Loading/>:
    ordered.length?<div className="overview-grid">{ordered.map(project=><Panel key={project.slug} title={project.title}>
     <div className="panel-body">
      <p>{project.question}</p><p className="meta">{project.method}</p>
      <Link className="quiet-link" prefetch={false} href={`/projects/${project.slug}/`}>Open project <ArrowRight size={14}/></Link>
     </div>
    </Panel>)}</div>:<Empty title="No projects available" text="Projects appear as they become available to this collection."/>}
  </section>
 </>;
}
