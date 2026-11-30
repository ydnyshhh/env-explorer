import {defineConfig} from "@playwright/test";
import {resolve} from "node:path";
const baseURL=process.env.EXPLORER_PREVIEW_URL??"http://127.0.0.1:"+(process.env.EXPLORER_PORT??"4173");
export default defineConfig({
 testDir:"./tests/browser",workers:2,timeout:30_000,
 testMatch:process.env.EXPLORER_TEST_HOSTED_UI?"**/hosted.spec.ts":process.env.EXPLORER_TEST_LOCAL_RESEARCH?"**/research.spec.ts":process.env.EXPLORER_TEST_REVIEW_METADATA?["**/explorer.spec.ts","**/review-release.spec.ts"]:"**/explorer.spec.ts",
 use:{baseURL,headless:true,launchOptions:{executablePath:process.env.EXPLORER_CHROME}},
 webServer:process.env.EXPLORER_PREVIEW_URL?undefined:{command:"node scripts/preview.mjs"+(process.env.EXPLORER_TEST_LOCAL_RESEARCH?" --research":""),cwd:resolve(import.meta.dirname,"../.."),url:baseURL,reuseExistingServer:true},
 reporter:"list",outputDir:"../../.local/qa/"+(process.env.EXPLORER_TEST_LOCAL_RESEARCH?"research-results":"test-results"),
});
