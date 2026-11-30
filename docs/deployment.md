# Deployment

Migration `20261201000200_review_releases.sql` enables 1.1 manifests alongside 1.0. Before a separately authorized rollout, back up the database and approved export receipts, and verify both versions with synthetic batches on a disposable stack. Apply the migration before admitting 1.1 exports. It adds three private audit tables and replaces the service-role publication function in place. It preserves existing data, RLS policies and the verification RPC.

To roll back before any 1.1 batches are admitted, restore the earlier function definition in a forward migration and remove the unused release tables and helper. After 1.1 data exists, pause 1.1 admissions and retain the upgraded schema and private history. A full rollback requires coordinated database and Storage recovery with owner review of affected access and receipts.

The source ships a local static export command and a hosted static export command. The hosted build requires a valid Supabase project URL and publishable key and can be tested with a disposable configuration. The local build uses the pinned public documentation catalog and can open owner-approved metadata from disk via Methodology.

## Supabase owner setup

Create one Free project. Run the migrations on the local disposable stack first. After explicit authorization, back up the production project and apply the reviewed migrations with the official Supabase CLI. Create a disabled collection first in the owner SQL editor.

```sql
insert into public.collections(slug,name,enabled)
values ('arim-labs','Reviewer collection',false);
```

Configure GitHub OAuth in Supabase. Use the callback URL shown by Supabase in the GitHub OAuth app. In Supabase Auth URL Configuration, set the verified Cloudflare origin as Site URL and allow its exact `/auth/callback/` URL. The browser stores a validated internal return path in session storage while sign-in is in progress. GitHub first-time identities need provider sign-up enabled to acquire their UUID. Sign-up grants no research data. Verify the callback flow in the deployed browser, restrict allowed redirect origins and grant the exact user identity separately. Supabase's built-in SMTP has recipient and rate limits, so the default flow uses GitHub identity.

Publish the owner-approved export and verify remote readback with the [operator runbook](operator-runbook.md). Once reviewer testing is authorized, enable the collection and grant the approved reviewer UUID and expiry.

```sql
update public.collections set enabled=true where slug='arim-labs';
```

## Cloudflare Pages owner setup

Connect the separate private dashboard repository to a Cloudflare Pages Free project only with owner authorization. Set the repository root as the build directory, framework preset **Next.js Static HTML Export**, build command `pnpm install --frozen-lockfile && pnpm build`, output directory `apps/web/out`, and approved production branch. Use the pinned Node and pnpm versions. Configure the two `NEXT_PUBLIC_SUPABASE_*` values from the reviewed Supabase project. The browser needs its publishable key. Keep all service credentials out of Pages.

On the real `pages.dev` URL, verify a direct refresh on project, task and callback URLs, unauthenticated denial, approved versus unapproved access, exact artifact bytes, mobile navigation, sign-out and revocation. Inspect the standalone hosted export using `pnpm audit:static apps/web/out --hosted`. Inspect generated content manually before sharing the real `/share/review/` URL.

## Budgets

The app uses free open-source packages and requires no inference. The operator plan uses 350 MB estimated DB and 700 MB storage ceilings, with an individual 20 MB object limit. Recheck actual usage and current service terms before deployment, including free project pausing and egress. Cloudflare's Pages limits include 500 free builds a month, 20,000 files and a 25 MiB per-file ceiling. Supabase's Free plan lists a 500 MB database and 1 GB file storage. Check the service console before relying on capacity or availability. [Supabase pricing](https://supabase.com/pricing) · [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [Cloudflare Next.js static export guide](https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/) · [Supabase GitHub login](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)

## Disposable local integration

Use Docker and Supabase CLI 3.4.0 with this repository's local configuration. Run commands from the repository root. Read keys from `supabase status -o json` into process environment variables and keep the service keys out of the frontend build and logs.

```bash
supabase start --exclude imgproxy,mailpit,studio,realtime,edge-runtime,logflare,vector,postgres-meta
node --test supabase/tests/access.test.mjs
uv run --project ingest python supabase/tests/cli_roundtrip.py
pnpm --filter explorer-web build:integration
pnpm audit:static apps/web/.integration-out --hosted
```

- For API tests set `EXPLORER_TEST_API_URL`, `EXPLORER_TEST_PUBLIC_KEY` and `EXPLORER_TEST_SERVICE_KEY` from the local status only. The tests use the disposable Docker database and synthetic identities.
- For the CLI round trip set `EXPLORER_SUPABASE_URL` and `EXPLORER_SUPABASE_SERVICE_KEY` to local values. The harness rejects non-loopback endpoints.
- For the integration build set `NEXT_PUBLIC_SUPABASE_URL` to the loopback API and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the local publishable key. Serve `apps/web/.integration-out` using `EXPLORER_STATIC_ROOT` and a separate `EXPLORER_PORT`. Run `pnpm test:browser` with that preview URL, the API test variables and `EXPLORER_TEST_HOSTED_UI=1`. This build is for local tests. Use the hosted build with actual production public configuration for Pages.
