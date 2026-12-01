# Deploy and verify the reviewer release

Use a dedicated Free Supabase project and a Git-connected Cloudflare Pages project for staging. Use synthetic evidence in staging. Production uses its own Free projects and GitHub OAuth app, the approved commit on `main`, and the exact approved collection manifests. Refer to the [release inventory](production-release-inventory.md) and [PR01–PR25 acceptance report](production-acceptance.md) for the current revision and observed results.

## Owner decisions and access

1. In Supabase, sign in and confirm the Free plan, open slots, organization and proposed data region. Approve the staging project name, region and creation before setup. Record the actual project reference, API HTTPS origin and publishable key from the dashboard. Use the official Supabase CLI login when migration planning starts. Keep the database password in your password manager. [Supabase dashboard](https://supabase.com/dashboard) · [Free project limits](https://supabase.com/docs/guides/platform/billing-faq)
2. Sign in to Cloudflare. Identify the Free account and authorize its GitHub integration for `ydnyshhh/env-explorer` only. Approve the exact Git ref and the initial external deployment before selecting **Save and Deploy**. The GitHub integration here connects the repository to Pages. The separate OAuth app below connects reviewer identities to Supabase. [Cloudflare dashboard](https://dash.cloudflare.com/) · [Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/)
3. Identify two owner-controlled GitHub accounts for the staging check. One receives an explicit expiring test grant after denied access is observed. The other stays unassigned. Verify the intended grant UUID through **Authentication → Users** in the matching Supabase dashboard. Enter credentials and complete consent in the official sign-in pages or local secure prompts.
4. Give explicit approval for each remote operation or an enumerated batch with the exact environment, project ref, code SHA, operation and evidence digest or identity and expiry where relevant. Creation, migrations, deployment, OAuth settings, collection changes, publication, grants and revocation each change remote state. Record approval for production separately after staging acceptance.

The Free allowance currently lists two active Supabase projects, 500 MB of database, 1 GB of file storage and 5 GB each of cached and uncached egress. Verify the account's actual available slots, limits and usage. If there is only one free slot, keep routine verification loopback and use a hosted synthetic preflight only with explicit approval for fixture isolation and retirement. Leave production publication blocked until staging data and access cannot contaminate it. Pages Free lists 500 builds per month, one concurrent build, 20,000 files and 25 MiB per static asset. The ingestion planner uses stricter bounds of 350,000,000 DB bytes, 700,000,000 Storage bytes and 20,000,000 bytes per private object. Source and kit limits may be lower. [Supabase pricing](https://supabase.com/pricing) · [Pages limits](https://developers.cloudflare.com/pages/platform/limits/)

## P1 · Build the exact candidate

Use a clean checkout of the candidate SHA. Confirm the Node pin in `.node-version`, the pnpm pin in `package.json` and the Supabase CLI version in the release workflow. Require the locked standard checks and full reviewer workflow on that SHA. A complete local equivalent is acceptable while remote dispatch awaits approval. After explicit GitHub approval, open the integration PR for review and record the exact merge and deployment revision. Record the exact hosted inventory, bytes, maximum asset size and digest outside the output directory. [Release workflow](../.github/workflows/release-verification.yml)

In a dedicated build shell set only the public app values below. Keep the CLI admin session separate.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://SUPABASE_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_PLACEHOLDER
NEXT_PUBLIC_EXPLORER_TITLE=Environment Explorer
```

Run `pnpm install --frozen-lockfile`, `pnpm build` and `pnpm audit:static apps/web/out --hosted` from the repository root. The optional `--inventory <outside-output-path>` emits file sizes and hashes for the exact export. The build script selects hosted mode, excludes the local source catalog and generates `_headers`. Run the same hosted audit in the Pages build. The Pages output is public static HTML and JavaScript. Research rows and private files are read from Supabase using the reviewer's session and RLS. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## P2 · Provision and verify the staging schema

Confirm the new project's Free plan, region, API origin and empty initial state. Use the official Supabase CLI `3.4.0` pinned by CI. It accepts an explicit `--remote=<ref>` on migration commands. Confirm the flags with `supabase db push --help` and `supabase migration list --help` if your executables differ. This version defaults to the local stack without the remote flag. Use separate staging and production CLI contexts. [Supabase CLI reference](https://supabase.com/docs/reference/cli/introduction)

```powershell
$Ref = '<EXACT_STAGING_PROJECT_REF>'
if ($Ref -cnotmatch '^[a-z]{20}$') { throw 'Set the exact approved project ref.' }
supabase --version
if ($LASTEXITCODE -ne 0) { throw 'CLI version check failed.' }
supabase login
if ($LASTEXITCODE -ne 0) { throw 'CLI sign-in failed.' }
supabase migration list "--remote=$Ref"
if ($LASTEXITCODE -ne 0) { throw 'Migration history check failed.' }
supabase db push "--remote=$Ref" --skip-vault --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Migration plan failed.' }
```

Match every pending migration filename and hash to the release inventory. Confirm the project's Postgres version and required platform schemas and roles. If an existing target has data, take an owner-approved backup first. A divergent migration history needs a reviewed corrective plan and another dry run. Apply only after the owner approves this ref and migration list.

```powershell
supabase db push "--remote=$Ref" --skip-vault
if ($LASTEXITCODE -ne 0) { throw 'Migration apply failed.' }
supabase migration list "--remote=$Ref"
if ($LASTEXITCODE -ne 0) { throw 'Migration readback failed.' }
```

Run the [read-only schema probe](../supabase/tests/deployment_schema.sql) in the SQL Editor of the approved project and record its result alongside the migration history. Inspect exact existing collection status:

```sql
select slug, enabled from public.collections where slug = 'arim-labs';
```

In a fresh, owner-authorized target, insert the disabled collection after confirming the query returned no row. The slug is the existing internal app lookup key. Use the display name below.

```sql
insert into public.collections (slug, name, enabled)
values ('arim-labs', 'Reviewer collection', false);
```

Keep it disabled through publication and remote readback. Preserve the private `research-artifacts` bucket, RLS, service-only publication and membership functions, and collection revision checks. Leave the local `supabase/config.toml` in the disposable test workflow.

## P3 · Deploy static Pages and configure GitHub sign-in

Connect the approved repository on the Free Pages plan. Use isolated Pages projects and project-specific Supabase origins for staging and production. At first deployment, use the settings below and record the **actual** stable `pages.dev` origin, deployment ID, Git SHA, UTC time and build result from the dashboard. Select **None** for previews in **Settings → Build → Branch control** and disable automatic production branch deployments so subsequent changes require separate release approval. Confirm the approved SHA before the initial deploy or any authorized deployment. [Next.js static export on Pages](https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/) · [Branch deployment controls](https://developers.cloudflare.com/pages/configuration/branch-build-controls/)

| Setting | Value |
| --- | --- |
| Pages project | Owner-approved staging project name |
| Framework preset | Next.js (Static HTML Export) |
| Root directory | Repository root |
| Production branch within the staging Pages project | Owner-approved staging branch |
| Production branch within the production Pages project | Approved `main` |
| Build command | `pnpm install --frozen-lockfile && pnpm build && pnpm audit:static apps/web/out --hosted` |
| Output directory | `apps/web/out` |
| Build system | Version 3 |
| `NODE_VERSION` | `22.23.5` |
| `PNPM_VERSION` | `10.30.3` |
| `SKIP_DEPENDENCY_INSTALL` | `1` |
| Application settings | The three public build values above for this target |

Pages v3 needs an explicit pnpm pin for this lockfile. Both pins have upstream release records. Match the approved checkout and verify both versions in the provider build log before promotion. Use the Pages Git mechanism for this release to keep the repository SHA tied to the deployed output. [Pages build image and overrides](https://developers.cloudflare.com/pages/configuration/build-image/) · [Node release](https://nodejs.org/en/blog/release/v22.23.5) · [pnpm release](https://github.com/pnpm/pnpm/releases/tag/v10.30.3)

Configure reviewer sign-in in the same environment:

1. In the Supabase dashboard, open **Authentication → Sign In / Providers → GitHub**. Copy the displayed Supabase callback URL, normally `https://SUPABASE_PROJECT_REF.supabase.co/auth/v1/callback`.
2. In GitHub **Settings → Developer settings → OAuth Apps**, register a dedicated GitHub OAuth app. Use the actual stable Pages origin as **Homepage URL** and the callback copied from Supabase as **Authorization callback URL**. The owner enters the GitHub client ID and secret in the GitHub provider settings in Supabase. [GitHub OAuth Apps settings](https://github.com/settings/developers) · [Supabase GitHub sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)
3. In Supabase **Authentication → URL Configuration**, set **Site URL** to the actual Pages origin and add the exact **Redirect URL** `https://ACTUAL_PAGES_HOST/auth/callback/`, with the trailing slash. Keep the production redirect allowlist limited to the exact production callback. Use the separate staging settings for previews and tests. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
4. Enable first-time GitHub Auth user creation if the owner uses self-service entry. Each new identity remains unassigned until the owner verifies it and grants access. Enable anonymous sign-in only for the approved reviewer link flow below. If registration will close after onboarding, document how the owner onboards future reviewers.
5. In the same tab where sign-in started, verify actual GitHub OAuth, app callback and return to the requested route. The app uses PKCE and validates the return path. Test an exact approved task or kit deep link, `/share/review/`, cancellation and a supplied external return URL. Record outcomes without copying codes, tokens, cookies or personal claims.

### Reviewer share links

Use a reviewer link to open the full approved collection in a new browser without a GitHub account. Anyone who receives or is forwarded the link can read and download the collection’s released evidence while the link is valid. Get approval for that audience and the exact collection contents before issuing or sharing the link.

Apply the reviewer links migration to the approved project and enable **Allow anonymous sign-ins** in that project’s Supabase authentication settings. Anonymous sessions by themselves have no collection access. Leave Auth rate limits in place. The static frontend exchanges the link for access tied to the current Supabase session. Existing GitHub grants use the same record and Storage policies. [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous)

Generate the token in a private owner shell with `node -e "const c=require('node:crypto'); const t=c.randomBytes(32).toString('hex'); console.log(t); console.log(c.createHash('sha256').update(t).digest('hex'))"`. The first line is the token and the second is the digest. Save the digest and an exact future expiry in the admin SQL editor after the target, evidence and audience are approved.

```sql
insert into explorer_private.reviewer_links(collection_id,token_sha256,expires_at)
select id,decode('<TOKEN_SHA256>','hex'),'<EXACT_FUTURE_UTC_EXPIRY>'::timestamptz
from public.collections where slug='arim-labs' and enabled
returning id,expires_at;
```

Confirm the insert returned one link ID before sharing `https://<APPROVED_HOST>/share/review/#access=<TOKEN>`. Store the link in a private place. Keep the link ID and expiry in the deployment receipt and keep the token out of receipts, logs and commits. Review additional release batches against the audience of every active link before adding them to the collection.

Verify the link in a fresh browser profile, open a sample and a recorded run, and verify an exact downloadable file. Check that a bare URL and a revoked or expired link leave an unassigned browser without access. Revoke an issued link by setting `revoked_at=now()` on its exact `id` in `explorer_private.reviewer_links`. Then verify that open sessions lose collection and Storage access. Previously downloaded copies stay with their recipients.

## P4 and P5 · Prepare, approve and verify exact exports

Generate the synthetic staging fixture in a new ignored directory. The fixture emits `review/` and a kit receipt with an expected index digest. Keep these fixture records confined to staging.

```powershell
$Fixture = '.local/deployment/staging/synthetic-fixture'
uv run --project ingest --locked --python 3.12 python ingest/tests/test_reviewer_kits.py $Fixture --collection arim-labs
if ($LASTEXITCODE -ne 0) { throw 'Synthetic fixture generation failed.' }
```

For production select the four separate, pin-validated public catalog exports first. Use the [operator runbook](operator-runbook.md#prepare-a-reviewer-release-offline), [quality contract](../packages/contracts/v1.1/quality-report.schema.json) and [kit preparation guide](reviewer-kits.md) for real task and run evidence. A real selection needs owner-reviewed fields, receipts, individually scoped artifacts, and redistribution decisions. Pending PolicyShift releases, restricted RewardHack archives, held-out content and raw OffSec instances stay outside the published set. The launch candidate must include substantive authorized real evidence for the intended review.

In the owner's separate PowerShell 7 admin shell set the target's exact `EXPLORER_SUPABASE_URL` and `EXPLORER_SUPABASE_SERVICE_KEY`. Review the provider project before entering the key into this process. Clear both variables with `Remove-Item Env:EXPLORER_SUPABASE_URL, Env:EXPLORER_SUPABASE_SERVICE_KEY` and close the shell at the end. Release and backup receipts exclude secret values. [Supabase admin key guidance](https://supabase.com/docs/guides/getting-started/api-keys#handling-secret-keys-safely)

```powershell
$Ref = '<EXACT_APPROVED_PROJECT_REF>'
if ($Ref -cnotmatch '^[a-z]{20}$') { throw 'Set the exact approved project ref.' }
$env:EXPLORER_SUPABASE_URL = "https://$Ref.supabase.co"
$env:EXPLORER_SUPABASE_SERVICE_KEY = Read-Host 'Supabase secret key from the approved project' -MaskInput
if ($env:EXPLORER_SUPABASE_SERVICE_KEY -cnotlike 'sb_secret_*') { throw 'Expected the project secret API key.' }

function Invoke-ReleaseIngest {
  & uv run --project ingest --locked --python 3.12 explorer-ingest @args
  if ($LASTEXITCODE -ne 0) { throw "Ingestion failed: $($args[0])." }
}
function Read-ObservedBytes([string]$Prompt) {
  $Value = Read-Host $Prompt
  if ($Value -cnotmatch '^(0|[1-9][0-9]*)$') { throw 'Enter the actual measured byte count.' }
  return [long]$Value
}
$Export = '<EXACT_REVIEW_EXPORT_DIRECTORY>'
$Digest = '<EXACT_OWNER_REVIEWED_MANIFEST_SHA256>'
$DbUsed = Read-ObservedBytes 'Current measured database bytes'
$StorageUsed = Read-ObservedBytes 'Current measured Storage bytes'
Invoke-ReleaseIngest validate --export $Export
Invoke-ReleaseIngest plan --collection arim-labs --export $Export --db-used $DbUsed --storage-used $StorageUsed
```

Use current measured nonnegative usage for the selected target. Verify the dashboard rather than substituting zero when usage is unknown. The plan and dry run validate local bytes and estimate quota impact. Check for existing remote identities and immutable dependency conflicts in the authorized dashboard. After the owner approves the exact target, collection and digest, bind the local approval and validate the resulting dry run.

```powershell
Invoke-ReleaseIngest approve --collection arim-labs --export $Export --manifest-sha256 $Digest
Invoke-ReleaseIngest publish --collection arim-labs --export $Export --dry-run --db-used $DbUsed --storage-used $StorageUsed
```

After separately confirming publication for that scope, compare the approved `$Ref` from the migration receipt with the admin origin, then publish and verify the exact commit receipt. Repeat for each approved export in dependency order. Re-measure quota after each batch.

```powershell
if ($env:EXPLORER_SUPABASE_URL -cne "https://$Ref.supabase.co") { throw 'Admin origin differs from the approved project ref.' }
Invoke-ReleaseIngest publish --collection arim-labs --export $Export --confirm-manifest $Digest --db-used $DbUsed --storage-used $StorageUsed
Invoke-ReleaseIngest verify --collection arim-labs --export $Export --batch $Digest
```

For staging, an authorized exact retry must report `reused: true` before any revocation test. Verify the same batch again. If a response is uncertain, run `verify` against the exact digest first. The CLI checks committed rows and re-reads object bytes. Retain staged objects until their references are established.

## P4 · Verify the hosted staging reviewer

Run the read-only smoke command in the public build shell after confirming the exact deployment SHA in Cloudflare. Set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for this target only. The runner checks the live origin and anonymous behavior. The Cloudflare dashboard supplies deployment provenance.

```powershell
$PagesOrigin = '<EXACT_HTTPS_PAGES_ORIGIN>'
$SupabaseOrigin = '<EXACT_SUPABASE_HTTPS_ORIGIN>'
$Revision = '<40_CHAR_DEPLOYED_SHA>'
node scripts/smoke-hosted.mjs --origin $PagesOrigin --supabase-origin $SupabaseOrigin --revision $Revision
if ($LASTEXITCODE -ne 0) { throw 'Hosted smoke checks failed.' }
```

After the approved synthetic batch verifies, separately authorize and enable its staging collection. Enablement grants no membership.

```sql
update public.collections set enabled = true
where slug = 'arim-labs' and enabled = false
returning slug, enabled;
```

Confirm the two staging Auth identities in separate clean browser profiles. Verify anonymous UI, exact REST and Storage denial, then authenticate with GitHub and verify each account is denied while unassigned. Preview the intended expiry in an admin shell and confirm the exact verified user UUID and scope with the owner again before applying.

```powershell
Invoke-ReleaseIngest grant --collection arim-labs --user $ReviewerId --expires $ExpiryUtc --dry-run
# After approval of the exact UUID, collection and future ISO 8601 UTC expiry:
Invoke-ReleaseIngest grant --collection arim-labs --user $ReviewerId --expires $ExpiryUtc --confirm
```

1. Keep the second identity unassigned. Exercise root, project, environment, internals, capabilities, datasets, study, task/anatomy, run, quality, kit and reproduction deep links with the authorized ordinary reviewer. Verify 404 handling, slash handling and direct reload. Check the visible text workspace, read-only editor, partial trace links and failed summary. Confirm withheld or held-out fixture material is absent from UI, membership, search, attachments and authenticated direct API reads where relevant.
2. Compare REST and Storage results for anonymous, unassigned and authorized accounts using the exact synthetic fixture rows and objects. Keep reviewer tokens in their browser sessions. Compare any authorized artifact's byte count and SHA-256 with the manifest. Save the browser ZIP locally and verify it with the authenticated kit index digest: `Invoke-ReleaseIngest verify-kit --file $DownloadedZip --manifest-sha256 $KitIndexDigest`.
3. Check sign-out then Back, connection failure and recovery, wrong record or missing file, first login and session expiry. Exercise 390, 768 and 1440 CSS px in light and dark themes, keyboard and reduced motion. Inspect root, callback, deep link, static asset and error responses for actual Pages headers. Record whether CSP is report-only or enforced. The repository ships a report-only CSP for the hosted configuration. [Pages response headers](https://developers.cloudflare.com/pages/configuration/headers/)
4. After approval for the exact disposable staging records, preview `Invoke-ReleaseIngest revoke-record --collection arim-labs --record $SyntheticRecordUuid --dry-run` and apply with `--confirm` in place of `--dry-run`. Confirm subsequent REST and Storage denial and that the open viewer clears the retired evidence on focus or its next visible membership check. Try the affected kit again. Preview and confirm `Invoke-ReleaseIngest revoke --collection arim-labs --user $ReviewerId --dry-run` for the synthetic reviewer, then verify the entire collection becomes inaccessible for that identity. Retain redacted outcomes only.

## P6 · Release production after staging acceptance

1. Obtain approval for the production project, region, Free slot, exact `main` SHA, initial deploy and the production OAuth app. Repeat migration, schema verification, disabled collection and Pages setup on production. Confirm separate project origin, keys and reviewer identities. Rerun checks for any differences from staging and verify the real Pages revision and public headers.
2. Validate, plan and obtain approval for each enumerated public catalog and real evidence manifest. Publish and verify the public catalog batches first, then the approved research batches. Compare actual per-project record totals and exact artifact readback to the approved exports. Leave the collection disabled if any check fails.
3. Obtain separate approval to enable the collection and grant an expiring membership to one verified owner-controlled production reviewer. Exercise the external reviewer journey with ordinary permissions and check anonymous and unassigned denial. Verify actual approved cases, run evidence, QA, visible inputs, sample files and kit ZIP where available. Report unavailable collections and artifacts according to the approved inventory. Use staging for revocation exercises.
4. Finish the [acceptance report](production-acceptance.md) with the verified stable `/share/review/` URL, deployment and manifest receipts, approved evidence coverage and measured quotas. The owner chooses when to share the link and whom to enroll. [Reviewer guide](reviewer-guide.md)

## P7 · Operate and recover

Store stage-specific approval references, migration plans, deployment IDs, manifest digests, usage observations and redacted results under the ignored `.local/deployment/` directory. Keep reviewer identities and source rights decisions in protected owner custody. Check actual DB and Storage usage, both egress categories, project health and deployment status before sharing and before a scheduled review. The owner can restore an inactive Free project in Supabase Studio. Verify access and exact evidence again after restoring. [Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)

Keep an encrypted owner-controlled backup of the approved exports and original object bytes, source pins, migration history, and the authorized collection, Auth and membership information needed for recovery. Preserve original receipts. Supabase CLI database dumps and private Storage files are separate backups. For an existing database, review and approve the exact backup and restore scope and rehearse recovery on an isolated target. [Supabase CLI database dump](https://supabase.com/docs/reference/cli/supabase-db-dump)

| Symptom | First action |
| --- | --- |
| Empty explorer or access denied | Check the target origin, enabled collection, exact user's membership and expiry, committed catalog batches and RLS-visible counts. |
| Wrong return URL or sign-in fails | Compare the OAuth app's Supabase callback to the Pages redirect allowlist, Site URL and same-tab PKCE flow. |
| Pages build fails | Check the exact SHA, public environment settings, tool pins, root/output paths, frozen install and audit error. |
| A sample, trace or kit is missing | Check approved scope, projection and dependency identity, RLS visibility and exact artifact ownership. |
| Checksum mismatch or uncertain commit | Stop admissions, verify the batch and bytes and retain objects until their references are known. |
| Quota or availability issue | Stop new publication, measure usage, restore a paused project through Studio if appropriate, and choose a smaller approved scope. |
| Accidental exposure | Escalate to the owner, identify the exact affected scope, then use approved collection disablement or exact revocation, remove unsafe deploys, rotate compromised secrets and retest anonymous denial. |

For a static regression, choose the last compatible known-good production deployment in **Workers & Pages → Deployments → Rollback to this deployment**, or prepare a reviewed forward fix. A Pages rollback changes the frontend deployment, while schema, research releases and grants retain their database histories. For database failures pause admissions, preserve receipts and assess a reviewed forward migration or coordinated database and Storage restore. Revocation blocks future authorized reads. Previously downloaded copies remain with their recipients and an already-issued signed URL can remain valid until expiry. [Cloudflare Pages rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)

To start a no-secret local stage receipt, save this shape as `.local/deployment/<stage>/receipt.json`. Record unknown values as `null`.

```json
{
  "stage": "staging",
  "status": "blocked_owner_action",
  "revision": null,
  "workflowRuns": { "standard": null, "release": null },
  "ownerApprovalRefs": [],
  "supabase": {
    "projectRef": null, "origin": null, "plan": null, "region": null,
    "migrationHistory": [], "schemaProbe": null
  },
  "pages": {
    "origin": null, "deploymentId": null, "deployedRevision": null,
    "deployedAtUtc": null, "assetInventorySha256": null
  },
  "approvedManifests": [],
  "measuredUsage": {
    "observedAtUtc": null, "databaseBytes": null, "storageBytes": null,
    "cachedEgressBytes": null, "uncachedEgressBytes": null
  },
  "acceptance": {},
  "reviewerUrl": null
}
```
