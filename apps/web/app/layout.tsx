import type {Metadata} from "next";
import {GeistSans} from "geist/font/sans";
import {GeistMono} from "geist/font/mono";
import {ResearchProvider} from "@/lib/session";
import "./globals.css";
import "./workspace.css";
const title=process.env.NEXT_PUBLIC_EXPLORER_TITLE||"Environment Explorer";
export const metadata:Metadata={title,description:"Browse agent environments, evaluation studies and research evidence."};
const themeScript="try{var t=localStorage.getItem('explorer.theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch{}";
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en" className={GeistSans.variable+" "+GeistMono.variable} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeScript}}/></head><body><ResearchProvider>{children}</ResearchProvider></body></html>;
}
