import {defineConfig} from "@playwright/test";
import {resolve} from "node:path";
const baseURL=process.env.EXPLORER_PREVIEW_URL??"http://127.0.0.1:"+(process.env.EXPLORER_PORT??"4173");
const localSpecs=["**/explorer.spec.ts","**/reviewer-ux.spec.ts","**/capabilities.spec.ts","**/quality.spec.ts","**/reproduction.spec.ts","**/reviewer-kits-public.spec.ts"];
const hostedSpecs=["**/hosted.spec.ts"];
if(process.env.EXPLORER_TEST_REVIEW_METADATA)localSpecs.push("**/review-release.spec.ts","**/task-anatomy.spec.ts");
if(process.env.EXPLORER_TEST_TRACE_FIXTURE){
 localSpecs.push("**/local-trace.spec.ts");
 hostedSpecs.push("**/hosted-trace.spec.ts","**/hosted-capabilities.spec.ts","**/task-anatomy.spec.ts");
}
if(process.env.EXPLORER_TEST_KIT_FIXTURE)hostedSpecs.push("**/hosted-reviewer-kits.spec.ts");
export default defineConfig({
 testDir:"./tests/browser",workers:2,timeout:30_000,
 testMatch:process.env.EXPLORER_TEST_HOSTED_UI?hostedSpecs:process.env.EXPLORER_TEST_LOCAL_RESEARCH?"**/research.spec.ts":localSpecs,
 use:{baseURL,headless:true,launchOptions:{executablePath:process.env.EXPLORER_CHROME}},
 webServer:process.env.EXPLORER_PREVIEW_URL?undefined:{command:"node scripts/preview.mjs"+(process.env.EXPLORER_TEST_LOCAL_RESEARCH?" --research":""),cwd:resolve(import.meta.dirname,"../.."),url:baseURL,reuseExistingServer:true},
 reporter:"list",outputDir:"../../.local/qa/"+(process.env.EXPLORER_TEST_LOCAL_RESEARCH?"research-results":process.env.EXPLORER_TEST_HOSTED_UI?"hosted-results":"test-results"),
});
