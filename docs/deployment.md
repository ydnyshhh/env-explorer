# Deployment

Migration `20261201000200_review_releases.sql` enables 1.1 manifests alongside 1.0. Before a separately authorized rollout, back up the database and approved export receipts, and verify both versions with synthetic batches on a disposable stack. Apply the migration before admitting 1.1 exports. It adds three private audit tables and replaces the service-role publication function in place. It preserves existing data, RLS policies and the verification RPC.

To roll back before any 1.1 batches are admitted, restore the earlier function definition in a forward migration and remove the unused release tables and helper. After 1.1 data exists, pause 1.1 admissions and retain the upgraded schema and private history. A full rollback requires coordinated database and Storage recovery with owner review of affected access and receipts.

The source ships a local static export command and a hosted static export command. The hosted build requires a valid Supabase project URL and publishable key and can be tested with a disposable configuration. The local build uses the pinned public documentation catalog and can open owner-approved metadata from disk via Methodology.

## Staging Supabase setup

After owner authorization, create one Free staging project and a single approved staging reviewer identity. Use only a dedicated synthetic export for the initial staging test. Apply the migrations on a disposable local stack first. Back up any existing authorized project before applying migrations and confirm the database project reference. Create a disabled collection in the staging SQL editor.

```sql
insert into public.collections(slug,name,enabled)
values ('arim-labs','Reviewer collection',false);
```

Create a GitHub OAuth app for the staging project and copy the exact Supabase callback URL into its Authorization callback URL. Enter the GitHub client ID and secret in Supabase Auth. In Supabase Auth URL Configuration set Site URL to the verified staging Pages origin, then add the exact staging `/auth/callback/` URL. Use a separate OAuth app and an exact production Pages origin and callback when production is authorized. Allow first-time sign-in to create a Supabase UUID. Sign-in alone grants no research data. [Supabase GitHub sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-github) · [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

For an authorized staging run, review the synthetic candidate’s manifest, prepare a dry-run plan, approve the exact SHA-256, and commit and verify that same digest using the [operator runbook](operator-runbook.md). Verify the exact rows, artifact bytes and SHA-256 from the staging project. Keep the production export and its approval separate.

Enable the staging collection once the synthetic batch verifies. In a clean browser, sign in with the single staging identity on a direct task URL. Confirm the GitHub flow returns to that path and that the app denies access to the unassigned UUID. In the staging Auth console, check the account’s provider identity and copy its exact Supabase UUID. Preview the grant with `explorer-ingest grant --user <uuid> --expires <UTC-ISO-time> --dry-run`. Apply the reviewed grant with `--confirm` in place of `--dry-run`.

```sql
update public.collections set enabled=true where slug='arim-labs';
```

## Cloudflare Pages staging setup

Connect an owner-approved repository and branch to a Pages Free staging project. The asset build is public once hosted, including assets built from a private repository. Set the repository root as the build directory, select **Next.js Static HTML Export**, use the pinned Node and pnpm versions, and set the output directory to `apps/web/out`. Use `pnpm install --frozen-lockfile && pnpm build && pnpm audit:static apps/web/out --hosted` as the build command. Provide the staging Supabase HTTPS URL in `NEXT_PUBLIC_SUPABASE_URL` and its publishable key in `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Keep service credentials in the owner’s separate CLI session. [Cloudflare Next.js static export guide](https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/)

### Owner sign-off

1. Start from a clean checkout. Run the release verification workflow or equivalent local checks. Run `pnpm audit --prod --audit-level=high` and resolve high and critical production advisories before going live.
2. Audit the standalone hosted build with `pnpm audit:static apps/web/out --hosted --inventory <path-outside-output>`. Compare its file list and SHA-256 hashes with the exact deployable directory. The script checks expected HTML and RSC paths, hashed Next bundles and fonts, browser configuration, known private markers and size limits. Inspect the accepted assets for research data before staging. Keep local snapshots, review exports, traces, administrative credentials and raw dumps outside Pages.
3. On the authorized staging Pages URL, check direct refresh on project, task, dataset, run and callback routes, signed-out denial, unassigned identity denial, and approved viewer access. Download the synthetic attachment and compare its SHA-256 and bytes with the manifest. Test the read-only editor, successful trace detail and sign-out followed by the Back button.
4. With the staging reviewer still assigned, open the synthetic run or task. Confirm an authorized record revocation using `revoke-record --record <uuid>` with the normal dry-run and confirmation sequence. Verify a direct REST or Storage request denies new access. Return to the open tab or wait for its next visible membership check to confirm that it removes the retired content. Then preview and confirm membership revocation with `revoke --user <uuid>`. Verify the open viewer loses access while previously saved bytes remain available to their holder.
5. Check the emitted `Content-Security-Policy-Report-Only` header on the actual Pages responses and inspect browser violations for direct refresh, OAuth callback, downloads, trace content and Monaco. The candidate permits same-origin assets, the configured Supabase API, inline Next hydration scripts and styles, and editor workers. Blocking remains disabled until the owner reviews browser evidence. [Cloudflare response headers](https://developers.cloudflare.com/pages/configuration/headers/)
6. Record the exact origin, revision, manifest and inventory digests, reviewer identity decision, measured quotas and results. Use a separate approval for the real hosted origin, production OAuth callback and production evidence. Local synthetic tests do not satisfy those production checks.

## Budgets

The app makes no model calls. Planning uses 350 MB estimated DB and 700 MB storage ceilings and a 20 MB object cap. On December 1, 2026, the published Pages Free limits were 500 monthly builds, 20,000 files and 25 MiB per file. Supabase listed a 500 MB database, 1 GB file storage, 5 GB uncached egress, 5 GB cached egress and pausing after a week of inactivity. Measure actual DB size, object storage and both egress categories in the authorized project before and after the synthetic release. Recheck current terms and console quotas before relying on a Free plan. [Supabase pricing](https://supabase.com/pricing) · [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)

## Disposable local integration

Build one mode at a time in a checkout. Next.js uses the same intermediate `.next` directory for static exports. The authenticated build excludes the local catalog at module resolution, and the hosted artifact audit checks the finished export before browser verification.

The manually dispatched [release verification workflow](../.github/workflows/release-verification.yml) generates every reviewer fixture in temporary storage. Its jobs cover the public and offline browser, the integration build, direct Auth/REST/Storage, SQL migrations and rollback-only fixtures, sorting parity, the CLI’s exact readback, and browser revocation and disconnection. It uses disposable credentials and performs no deployment. The same checks can run locally before any owner-approved staging action.

Use Docker and Supabase CLI 3.4.0 with a fresh disposable local project. Run commands from the repository root. Read keys from `supabase status -o json` into process environment variables and keep service keys out of the frontend build and logs. Repeat the hosted suite against a fresh database after a test revokes the synthetic trace.

```bash
supabase start --exclude imgproxy,mailpit,studio,realtime,edge-runtime,logflare,vector,postgres-meta
node --test supabase/tests/access.test.mjs
uv run --project ingest python supabase/tests/cli_roundtrip.py
pnpm --filter explorer-web build:integration
pnpm audit:static apps/web/.integration-out --hosted --integration
```

- For API tests set `EXPLORER_TEST_API_URL`, `EXPLORER_TEST_PUBLIC_KEY` and `EXPLORER_TEST_SERVICE_KEY` from the local status only. The tests use the disposable Docker database and synthetic identities.
- For the CLI round trip set `EXPLORER_SUPABASE_URL` and `EXPLORER_SUPABASE_SERVICE_KEY` to local values. The harness rejects non-loopback endpoints.
- For the integration build set `NEXT_PUBLIC_SUPABASE_URL` to the loopback API and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the local publishable key. Serve `apps/web/.integration-out` using `EXPLORER_STATIC_ROOT` and a separate `EXPLORER_PORT`. Run `pnpm test:browser` with that preview URL, the API test variables and `EXPLORER_TEST_HOSTED_UI=1`. This build is for local tests. Use the hosted build with actual production public configuration for Pages.
- Generate the synthetic browser release with `ingest/tests/test_reviewer_kits.py`. Pass its directory as `EXPLORER_TEST_TRACE_FIXTURE` and `EXPLORER_TEST_KIT_FIXTURE`. Use `EXPLORER_TEST_KIT_DOWNLOAD` for an ignored output path and verify the browser ZIP against the fixture receipt with `explorer-ingest verify-kit`. [Kit fixture](reviewer-kits.md#run-the-synthetic-fixture) · [Release workflow](../.github/workflows/release-verification.yml)
