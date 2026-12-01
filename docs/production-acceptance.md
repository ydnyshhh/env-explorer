# Production acceptance

**Production is live.** The current release was verified through an ordinary guest session on December 1, 2026. Start from an authorized share link for reviewer access. The origin also serves the sign-in page for visitors without a session. [Production Environment Explorer](https://env-explorer-review.pages.dev/)

## Hosted production verification

| Item | Observed result |
| --- | --- |
| Pages deployment | Deployment `4233e089-9538-4c87-8503-64a6e5d90642` serves the reviewer release at `4b00e3fcc42ae8fa3918aca3dc9f51c1b44de3d7`. Cloudflare built and audited the exact merge revision on December 1, 2026. [Deployment](https://dash.cloudflare.com/e0229a86fb5c5900230af61396b2fe37/pages/view/env-explorer-review/4233e089-9538-4c87-8503-64a6e5d90642) |
| CI | The release PR's standard verification and public browser job passed. The first disposable hosted run reached a stale assertion for the previous landing page. The test-only follow-up checks the case-study entry and the project heading. [Release PR](https://github.com/ydnyshhh/env-explorer/pull/3) · [Follow-up checks](https://github.com/ydnyshhh/env-explorer/pull/4/checks) |
| Database | All seven tracked migration versions were applied and read back, from `20261130000100` through `20261201000600`. The remote journals include `20261201000100`, `20261201000200`, `20261201000300`, `20261201000400` and `20261201000500`. [Migrations](../supabase/migrations) |
| HTTPS and permission checks | 29 smoke checks passed. A fresh browser without a grant was redirected to sign-in. Anonymous table reads were denied. |
| Guest walkthrough | A clean browser redeemed the existing expiring share link without GitHub. It verified all 16 PolicyShift filters and 18 sample rows, matched the text of 15 pinned prompts, and opened the full 15-row source-instruction dataset. |
| Recordings and files | Earlier guest walkthroughs opened three PolicyShift scripted references, 57 RewardHack-Gym replays, and four SWG replays and followed a tool result to its matching call. One approved SWG CSV matched its original file digest. |
| Reviewer kit downloads | The fresh guest downloaded all three ZIPs from Sample kits. Offline verification matched each archive and all of its members to the authenticated kit manifest. |
| Measured storage | After the kit release the database measured 24,377,011 bytes and Storage measured 437,145 bytes. Egress was outside this measurement. |

### Active publication counts

These counts come from the production readback on December 1, 2026. A detailed replay count covers an active run with a linked replay bundle. Published study aggregates and QA methodology remain separate.

| Project | Definitions | Task samples | Run summaries | Linked replay bundles | Downloadable QA reports | Reviewer kits |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PolicyShift | 16 | 18 | 3 | 3 | 0 | 1 |
| RewardHack-Gym | 20 | 26 | 58 | 57 | 0 | 1 |
| Synthetic Workspace Gym | 17 | 402 | 183 | 4 | 0 | 1 |
| OffSecGym | 3 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **56** | **446** | **244** | **64** | **0** | **3** |

OffSecGym has three documented range examples and five published aggregate studies. PolicyShift's three individual runs are scripted reference replays. Its pending M17 and Q14 research remains gated.

### Browser ZIP verification receipts

| Kit | Content files | Verified manifest SHA-256 |
| --- | ---: | --- |
| PolicyShift scenario instructions | 3 | `42a005aaa95de7ebd0709874f2bd2bde4105541c7c1f255757cf3aa413aab972` |
| RewardHack-Gym symbolic mismatch | 4 | `030b82ba131acb87cce026deb3779040a1d12b1ca9b9faa655f1942824b90e38` |
| SWG qualified workspaces | 8 | `fbe1d10a74e9f8acc9389837389c8f4b148d50e6c37c0c449decc16ef38c6853` |

## Reviewer experience release

A fresh Chromium session redeemed the share link on the production site. It opened the reviewer introduction and all four case studies, verified the replay links for three PolicyShift references and the selected RewardHack-Gym and SWG runs, and opened the OffSecGym aggregate comparison. It downloaded and parsed the SWG task contract JSON, checked composition over the 12 approved SWG demonstration tasks, and verified the introduction and Case Studies index at a 390 px viewport. The removed Collection Coverage route returned 404 and its entry was absent from the reviewer navigation.

Four SWG generation-to-evaluation demonstrations also passed offline on the pinned source revision. Each completed default generator validation, submitted through the reference procedure, and received a score of 1.0 when a separate evaluator invocation checked the saved final workspace. [Reproduction guide receipts](reproduction-guides.md)

## Historical offline acceptance

The remaining sections record the checks and blockers at the original offline candidate. The production observations above supersede the historical deployment and publication states.

| Release item | Observed state |
| --- | --- |
| Exact locally tested code | `52ceb4ce8e48dfa329b76f5ddfc1e468a737a9d1` on `codex/production-integration` |
| Source and PR | Current `origin/main` and `22c1c48` are in the branch history. Local quality, kit and reproduction work is integrated. The branch is local and a production PR requires authorization. [Inventory](production-release-inventory.md) |
| GitHub CI | Run `46607358032` passed at `22c1c48`, and the full reviewer workflow `46596091363` passed at `3edcec4`. The new candidate has no remote run. [Standard run](https://github.com/ydnyshhh/env-explorer/actions/runs/46607358032) · [Reviewer run](https://github.com/ydnyshhh/env-explorer/actions/runs/46596091363) |
| Staging origin and provider targets | No owner-approved Pages origin or Supabase ref supplied. Dashboard sign-in is required. |
| Production origin and reviewer URL | Pending approved target, deploy, OAuth, exact publication and ordinary-reviewer acceptance. |
| Migration history | All six versions applied in order on a fresh disposable Supabase project. The schema and privilege probe passed there. Remote migration history awaits the exact staging target. [Schema probe](../supabase/tests/deployment_schema.sql) |
| Published research | No cloud publication performed. Four public catalog candidates and a withheld real shortlist were prepared offline. |
| Actual quotas | Cloud database, Storage, cached and uncached egress and Free project slots are unmeasured. The public provider allowances are documented in the runbook. |

## Local verification

The checks used Node `22.23.5`, pnpm `10.30.3`, locked Python `3.12.11` and Supabase CLI `3.4.0`. Node and pnpm came from the workspace’s pinned tooling because the managed Corepack shim uses a shared system path.

| Check | Results and executed commands |
| --- | --- |
| Dependencies, lint, types and unit tests | Frozen pnpm install, `pnpm lint` and `pnpm typecheck` passed. `pnpm test` passed 42. `node --test scripts/audit-static.test.mjs scripts/build-config.test.mjs scripts/smoke-hosted.test.mjs` passed 12. |
| Python | `uv sync --project ingest --locked --python 3.12` and `uv run --project ingest --locked --python 3.12 pytest -q` passed. 101 tests. |
| Source pins | The capability, quality and reproduction validators ran with `--check-pinned-sources`. The four public catalog extracts validated at their reviewed pins. |
| Exports and byte audits | `pnpm build:local` passed with 126 files and 5,524,791 bytes. `pnpm build` with inert HTTPS placeholder configuration passed with 125 files and 5,461,004 bytes. `pnpm --filter explorer-web build:integration` passed with 125 files and 5,461,011 bytes. All three exact output audits passed. The largest file in each was 2,469,664 bytes. Inventories were written outside the deployable directories. |
| Dependency advisories | `pnpm audit --prod --audit-level=high` passed with seven low and 18 moderate advisories. No high or critical advisories were reported. |
| Disposable access and readback | The SQL schema probe, `node --test supabase/tests/access.test.mjs`, CLI roundtrip, trace SQL, study parity, review-release, research-query and collection-revision checks passed. |
| Synthetic release and retry | Against the disposable `127.0.0.1` API, the CLI published the synthetic test batch once, verified 108 records and nine objects, retried with `reused: true`, and verified the same counts and bytes again. |
| Browser | `pnpm test:browser --workers 1` passed all 46 public and approved-offline checks, with one hosted-only skip. The unchanged 390 px capability matrix case passed after an initial timeout in the two-worker run. The separate authenticated run passed five checks, with two offline-only skips. `explorer-ingest verify-kit` confirmed the seven-file browser ZIP against the fixture digest. |

The unapproved cloud staging candidate is independently materialized from the same synthetic generator. Its batch digest is `e90536b4951ae60cd6af08dcd92ae0f7b7fe827e7e97e4f6b7b9a1c695968ef5`. The nine objects total 16,249 bytes. The estimated incremental database size is 351,339 bytes. The kit index digest is `92ba80f4da947c3f83fe86eae2215db66987021199c48c049670aaa6dcd139d5` for seven content files and 3,864 uncompressed content bytes. The offline staging candidate has no approval receipt. The reviewed digest, intended staging project and measured quotas must appear in the owner’s approval.

## Real release preparation

| Catalog candidate | Records | Manifest SHA-256 |
| --- | ---: | --- |
| PolicyShift | 27 | `3851f631e876d86a164889b194962a30f0e5da34c20f6f15ba6036c979071231` |
| RewardHack-Gym | 26 | `c52906a9fad1a233aa86974664bfba90cdff6fc94ce8b43c58c6fc4314f39a2b` |
| Synthetic Workspace Gym | 22 | `2f1e7bdb2dcefd06145c195a7f2665c86b6ed5a3b3d2fe9c5ba7c5d0f8fc4062` |
| OffSecGym | 12 | `562995019768efb7ff00d7bb704492b28fdf5487ad9192ec6d783d7da201735b` |

The four unapproved public exports contain 87 metadata records, including 56 environment definitions, 14 studies, six dataset profiles, seven graphs and four projects. They contain zero Storage objects. The sum of offline DB estimates is 296,226 bytes. The offline dependency audit matched all 74 public rows used by reviewer preparation. The local inventory found 453 tasks, 653 run summaries, 8,422 event projections and 386 local trace bundles. These totals describe the local snapshot.

The owner-only shortlist includes 20 SWG tasks, 12 RewardHack-Gym enterprise tasks, 22 run summaries, three datasets, one local study and 51 individually proposed SWG text previews. All selections are withheld until review. Existing PolicyShift M17 source gates and OffSecGym’s descriptive scope apply. The full-coverage dry run reported 148 source-release blocks, 24 source-QA blocks and 944 withheld identities. The compact dry run reported 58 withheld identities. Both exported zero records, generated no manifest digest and issued no approval. Local trace envelopes still require an exact owner-reviewed event and field selection in the approved trace format. Real QA reports and kits require their own authorized members and bytes.

## PR01–PR25

| ID | Status | Evidence or required next action |
| --- | --- | --- |
| PR01 | Passed locally | Remote history rechecked. The clean integration code revision includes capability, anatomy, quality, kits and reproduction. [Baseline inventory](production-release-inventory.md) |
| PR02 | Blocked on authorized push | Locked standard checks ran locally. Run GitHub standard CI on the approved candidate and final `main` revision. |
| PR03 | Passed locally | Full disposable release workflow equivalent, including the new browser features and exact readback. Run IDs await the authorized GitHub handoff. |
| PR04 | Partial | Candidate exports audited with placeholder and disposable public configuration. Audit the exact provider build with its approved public settings before activation. |
| PR05 | Partial | Public Free allowances verified. Owner must verify the actual plan, slots, region and usage in the intended accounts. |
| PR06 | Blocked on staging target | Applied six migrations to the disposable project. Link to the exact authorized staging ref, run list and dry-run, then obtain approval to apply. |
| PR07 | Partial | Private bucket, RLS, reviewer reads and admin-only operations passed on loopback. Repeat the structural probe and ordinary-role tests on staging. |
| PR08 | Blocked on staging deploy | Record stable HTTPS origin, exact revision and deployment ID after approval. |
| PR09 | Blocked on staging OAuth | Configure GitHub and Supabase callbacks for that origin. Verify with the owner-controlled GitHub identity and exact deep-link return. |
| PR10 | Partial | Anonymous and unassigned users were denied in local tests. Repeat with actual hosted REST, Storage and UI. |
| PR11 | Partial | Disposable reviewer completed the walkthrough. Repeat with the scoped staging grant and an ordinary account. |
| PR12 | Partial | 108 synthetic records and nine objects verified across an exact loopback retry. Perform the authorized staging publish, retry and readback. |
| PR13 | Partial | Disposable browser tests cover record and membership revocation and active evidence clearing. Repeat on authorized external staging test material. |
| PR14 | Blocked on evidence decisions | Source receipts and a withheld selection draft exist. Owner must decide exact fields, artifacts and redistribution. |
| PR15 | Partial | Four catalog exports validate at the published pins, and the local hosted build excludes the catalog fallback. Verify live counts and pinned links after approved public batches. |
| PR16 | Partial | Offline shortlist and current gate checks document the omissions. Re-run validation with the exact owner-reviewed selection before producing any real digest. |
| PR17 | Blocked on exact authorization | Owner approval of production target and each reviewed digest is required. |
| PR18 | Blocked on production activation | Await staging pass, approved `main` revision, separate production target and OAuth/build configuration. |
| PR19 | Blocked on publication | Record successful verification of each approved production batch and every object after publication. |
| PR20 | Blocked on real reviewer | Verify actual task, anatomy, run and QA evidence through an authorized ordinary production reviewer session. |
| PR21 | Blocked on approved production evidence | Verify exact downloaded bytes and any approved production kit from that session, including denial of withheld content. |
| PR22 | Passed locally | Exact source validators and browser checks cover public reproduction guides. One benign SWG guide has a recorded local execution receipt. [Reproduction guide inventory](reproduction-guides.md) |
| PR23 | Partial | Desktop, mobile, keyboard, sign-out and disconnect tests ran locally. Repeat on the actual hosted origin with the owner-controlled account. |
| PR24 | Partial | Hosted candidate emits baseline headers and report-only CSP. The smoke runner inspects actual Pages responses once the origin is available. |
| PR25 | Partial | Backup, pause, rollback and handoff are documented. Actual provider usage, revision, deployment receipts and stable reviewer URL await authorization and live checks. |

## Approvals in order

1. Confirm the intended Free Supabase staging ref and region, the Cloudflare account or Pages project, and two owner-controlled GitHub test identities. Sign in using the provider UI and the official CLI. Keep credentials in the provider or the dedicated admin shell.
2. Authorize the exact local candidate branch push and PR, and the staging project/configuration, migrations, synthetic batch, reviewer grant and revocation on the named resources. The integration uses a separate local worktree. It preserves the source checkout and its local evidence.
3. After staging passes, review the ignored shortlist, independently clear the chosen fields and artifacts, and approve each exact manifest for the exact production project. Authorize merger and deploy activation separately where required.
4. Verify real readback and the production journey with the ordinary owner-controlled reviewer before sharing the stable URL. [Production runbook](production-deployment.md) · [Reviewer guide](reviewer-guide.md)
