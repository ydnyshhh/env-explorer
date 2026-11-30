import { notFound } from "next/navigation";
import { Screen } from "@/components/screen";
import { slugSchema,slugs } from "@/lib/contracts";
export function generateStaticParams(){return slugs.map(slug=>({slug}));}
export const dynamicParams=false;
export default async function Page({params}:{params:Promise<{slug:string}>}){
 const parsed=slugSchema.safeParse((await params).slug);
 if(!parsed.success)notFound();
 return <Screen view="project" project={parsed.data}/>;
}
