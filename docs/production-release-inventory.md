# Production release inventory

Ref and workflow metadata were refreshed from GitHub on 1 December 2026. `origin/main` is an ancestor of the capability branch. The production integration worktree starts there and carries the 64 file changes from the local reviewer-quality checkout as a verified local commit. The original checkout and its ignored evidence stay separate.

| Source | Exact revision | Finding |
| --- | --- | --- |
| `origin/main` | `f5f50bc0be85aa378a42deb12c8e7d34cd85d252` | Contains merged PR #1 and the predeployment changes. |
| `origin/codex/predeployment-r2-r5` | `7b37a821a33c584436b8a36f17d498430e54ba92` | Included in `main` through PR #1. |
| `origin/codex/capability-matrix-task-anatomy` | `22c1c48934919b914f064f8ecde4cf9e0701a0da` | Contains capability matrix, task anatomy, PolicyShift trace display and workspace demonstration follow-ups. |
| Local `codex/production-integration` feature baseline | `9b0b2654bdb83af87e3fa83f5ff66c92cf6490e6` | Adds the quality, kits and reproduction work found in the original worktree. There was no matching remote branch or open PR. |

The standard workflow was successful on `22c1c48`. The full reviewer workflow cited in the earlier report ran on `3edcec4`. Both are historical evidence. Candidate CI and the eventual approved `main` revision require their own checks. [Standard CI](https://github.com/ydnyshhh/env-explorer/actions/runs/46607358032) · [Earlier reviewer workflow](https://github.com/ydnyshhh/env-explorer/actions/runs/46596091363)

## Integrated release surface

The static build retains every existing reviewer route and adds `/quality/`, `/reviewer-kits/` and `/reproduce/`. The static auditor defines the complete route and asset inventory. The hosted build reads project, environment, dataset, study and graph records from the current authenticated Supabase collection. Reserved dataset-owned QA and kit indexes use the ordinary artifact permissions and exact source receipts. The Python `verify-kit` command verifies ZIPs offline. The current Quality and Reproduce manifests contain 29 checks and nine guides, and one SWG generation guide carries an observed offline receipt. [Static inventory](../scripts/audit-static.mjs) · [Quality and kits verification](reviewer-quality-acceptance.md)

The build and workflow pins are Node `22.23.5`, pnpm `10.30.3`, Supabase CLI `3.4.0` and Python `3.12` for CI. Main runtime pins include Next.js `15.5.28`, React `19.2.7`, Supabase JS `2.99.3`, Zod `4.6.6` and fflate `0.8.3`. Cloudflare Pages v3 supports explicit Node and pnpm version overrides. The pinned versions are published upstream. The actual hosted build remains the verification of the provider image. [Pages build image](https://developers.cloudflare.com/pages/configuration/build-image/) · [Node release](https://nodejs.org/en/blog/release/v22.23.5) · [pnpm release](https://github.com/pnpm/pnpm/releases/tag/v10.30.3)

## Database migrations

The ordered SHA-256 values below use the canonical Git blob bytes. Windows checkouts with CRLF conversion have different file byte digests. The disposable migration history uses these six versions. The production integration adds a read-only structural and grant probe. [Schema probe](../supabase/tests/deployment_schema.sql)

| Migration | SHA-256 |
| --- | --- |
| `20261130000100_research.sql` | `63a0c44dd45d8d8441e123616ecab46f3e24c2f090244448b543d7b0f2b0183d` |
| `20261201000100_environment_run_index.sql` | `2cc2efc36d6f54779e6669f9b9c80af6092b6622e29135c8109a342ae9784d5c` |
| `20261201000200_review_releases.sql` | `ef9448c70258f9e580d7b68fb921b247da8c59f9a6d771bf4ab2af46824829be` |
| `20261201000300_review_trace_details.sql` | `27295f7fd80fd0a330c7e74aca3c8d29bab7b588d16a7ffb44c541809a47fcf1` |
| `20261201000400_research_queries.sql` | `4380f0f4368f48d6eed0e98e081fbde60dafa5727c1693d568402a3fd9e1b9dd` |
| `20261201000500_collection_evidence_revision.sql` | `4ff837cd4ba7d83b1da10a23d4b27c7e7d923322d53e65e83e7f6117038395aa` |

## Public source pins and launch evidence

| Project | Source pin | Expected scope |
| --- | --- | --- |
| PolicyShift | `18fb25bde57e41f65f8f36ac9ed5525d0e192de5` | Public catalog and research reports. Individually recorded M17 tasks and runs are gated. |
| RewardHack-Gym | `db719e970b6e62b22548f3264b7364d8b4308f79` | Public catalog and reports. Candidate enterprise task and summary selections need owner review. |
| Synthetic Workspace Gym | `2fa215c578f84ac7b792bbbeba7451bfbfd803d9` | Public catalog and guides. Candidate visible tasks, runs and files need individual clearance. |
| OffSecGym | `cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5` | Public architecture, range descriptions and aggregate research. |

The four independent candidate catalog exports validate offline. Their pins and shared dependencies match the release input. An authorized real release still needs exact owner-reviewed fields and byte selections. A local trajectory capture requires a separately reviewed projection and attachment before it can appear in a release. [Source inventory](source-inventory.md)

## Owner decisions

1. Identify the Free staging Supabase and Cloudflare account, confirm data region and authorize exact repository, migration and Pages operations. Keep the staging collection synthetic.
2. Verify two owner-controlled GitHub identities for staging. Authorize the test manifest and the scoped test grant and revocations after reviewing the exact target and IDs.
3. Review the ignored candidate inventory and choose real task fields and artifacts with source permissions and independent redistribution decisions. Review each exact production batch digest and the selected target before any publication.
4. Authorize the reviewed integration PR and production deployment separately after the exact revision passes the release checks. Confirm the production Free project, OAuth settings, initial test identity and collection activation before sharing the stable URL.

See the [production runbook](production-deployment.md) and [acceptance report](production-acceptance.md).
