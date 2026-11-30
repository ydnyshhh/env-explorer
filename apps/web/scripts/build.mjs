import { spawnSync } from "node:child_process";
const mode = process.argv[2];
const authenticated = mode === "hosted" || mode === "integration";
if (authenticated) {
  for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) {
    try { process.loadEnvFile(file); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  const validUrl = url && (mode === "hosted" ? /^https:\/\/[a-z0-9-]+\.supabase\.co$/ : /^http:\/\/(?:127\.0\.0\.1|localhost):[0-9]+$/).test(url);
  if (!validUrl || !key || !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) {
    console.error(mode==="hosted" ? "Hosted build requires a Supabase project HTTPS URL and sb_publishable_ browser key." : "Integration build requires a loopback Supabase URL and sb_publishable_ browser key.");
    process.exit(1);
  }
}
if (mode !== "dev") {
  const lint = spawnSync(process.execPath, ["node_modules/eslint/bin/eslint.js", "app", "components", "lib", "tests", "scripts"], {stdio:"inherit"});
  if (lint.status !== 0) process.exit(lint.status ?? 1);
}
const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", ...(mode==="dev"?["dev"]:["build","--no-lint"])], {
  env: { ...process.env, ...(mode==="integration"?{EXPLORER_OUTPUT_DIRECTORY:".integration-out"}:{}), NEXT_PUBLIC_EXPLORER_MODE: authenticated ? "hosted" : "local", NEXT_TELEMETRY_DISABLED: "1" },
  stdio: "inherit",
});
process.exit(result.status ?? 1);
