import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const mode = process.argv[2];
const authenticated = mode === "hosted" || mode === "integration";
const publicNames = new Set(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_EXPLORER_MODE", "NEXT_PUBLIC_EXPLORER_TITLE"]);
const privateNames = /(?:^|_)(?:SERVICE_(?:ROLE_)?KEY|SUPABASE_(?:SECRET_KEY|ACCESS_TOKEN|DB_(?:URL|PASSWORD))|(?:DATABASE|POSTGRES|DB)_(?:URL|URI|PASSWORD)(?:_NON_POOLING)?|PGPASSWORD|(?:GITHUB|GH)_TOKEN|CLIENT_SECRET|(?:CLOUDFLARE|CF)_API_(?:TOKEN|KEY))$/i;
let apiOrigin;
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
  apiOrigin = new URL(url).origin;
  const unapproved = Object.keys(process.env).filter(name => name.startsWith("NEXT_PUBLIC_") && !publicNames.has(name));
  const title = process.env.NEXT_PUBLIC_EXPLORER_TITLE;
  if (unapproved.length || (title !== undefined && (!title || title.length > 80 ||
      [...title].some(char => char.charCodeAt(0) < 32) || /sb_secret_|eyJ[A-Za-z0-9_-]{12,}\.eyJ/i.test(title)))) {
    console.error("Hosted build received an unapproved browser variable or title. Inspect public configuration.");
    process.exit(1);
  }
  const privateFiles = [".env.production.local", ".env.local", ".env.production", ".env"];
  for (const file of privateFiles) {
    try {
      const declarations = readFileSync(file, "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm);
      if ([...declarations].some(([, name]) => privateNames.test(name))) {
        console.error("Keep administrative credentials outside frontend environment files.");
        process.exit(1);
      }
    } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  if (Object.keys(process.env).some(name => privateNames.test(name))) {
    console.error("Clear administrative credentials from the frontend build environment.");
    process.exit(1);
  }
}
const buildEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !privateNames.test(name)));
if (mode !== "dev") {
  const lint = spawnSync(process.execPath, ["node_modules/eslint/bin/eslint.js", "app", "components", "lib", "tests", "scripts"], {stdio:"inherit",env:buildEnv});
  if (lint.status !== 0) process.exit(lint.status ?? 1);
  for (const name of ["capabilities", "quality", "reproduction"]) {
    const validation = spawnSync(process.execPath, ["--import", "tsx", `scripts/validate-${name}.ts`], {stdio:"inherit",env:buildEnv});
    if (validation.status !== 0) process.exit(validation.status ?? 1);
  }
}
const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", ...(mode==="dev"?["dev"]:["build","--no-lint"])], {
  env: { ...buildEnv,
    ...(mode==="integration"?{EXPLORER_OUTPUT_DIRECTORY:".integration-out"}:{}),
    ...(!authenticated?{NEXT_PUBLIC_SUPABASE_URL:"",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:""}:{}),
    NEXT_PUBLIC_EXPLORER_MODE: authenticated ? "hosted" : "local", NEXT_TELEMETRY_DISABLED: "1" },
  stdio: "inherit",
});
if (authenticated && result.status === 0) {
  const output = mode === "integration" ? ".integration-out" : process.env.EXPLORER_OUTPUT_DIRECTORY || "out";
  const policy = ["default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "object-src 'none'", "form-action 'self'",
    "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
    "font-src 'self'", "worker-src 'self' blob:", "connect-src 'self' " + apiOrigin].join("; ");
  const baseline = readFileSync("public/_headers", "utf8").trimEnd();
  writeFileSync(join(output, "_headers"), baseline + "\n  Content-Security-Policy-Report-Only: " + policy + "\n");
}
process.exit(result.status ?? 1);
