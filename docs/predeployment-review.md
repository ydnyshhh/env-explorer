# Predeployment review

The brief’s baseline is commit `0296abfb2616cb587e52d601d9d57d3ae2c9008b`. The checkout matched it before work began on `codex/predeployment-r1`. The checked-in catalog contains four projects, 56 environments, 14 studies and six dataset profiles. The local documentation reports 439 task samples, 653 run summaries and 6,744 events. This review did not reopen the real snapshot to verify those counts.

## Findings verified against the baseline

| Brief finding | Evidence and disposition |
| --- | --- |
| P0.1 Local evidence had no authorized projection path | The [local snapshot builder](../scripts/local-research.py) emits separate origins, membership and trace digest maps. The [CLI](../ingest/src/explorer_ingest/cli.py) originally accepted hand-authored reviewer JSONL. R1 adds an explicit, offline selection and preparation path. |
| P0.2 Detailed hosted traces were unavailable | The [trace hook](../apps/web/lib/use-local-trace.ts) reads local bundles. Shared events carry summaries, and the Storage artifact ownership contract covers tasks and datasets. Hosted trace parity remains R2. |
| P0.3 Hosted datasets had a 25-ID preview | The [record contract](../apps/web/lib/contracts.ts) caps the ID list and the [hosted adapter](../apps/web/lib/data.ts) also bounds its query. Local membership uses the separate full map. R1 exposes the exact approved subset count. Full hosted membership remains an R2 release decision. |
| P0.4 Data identity followed source Git revision | The [legacy adapter](../ingest/src/explorer_ingest/adapters.py) used the code revision in stable UUIDs. The [original migration](../supabase/migrations/20261130000100_research.sql) could retire an entire prior code revision. R1 adds immutable snapshot lineage and exact record corrections while preserving legacy receipt verification. |
| P0.5 Hosted access and separation needed production validation | The [baseline database policies](../supabase/migrations/20261130000100_research.sql) enforce collection membership and record visibility. [Membership checks](../apps/web/lib/session.tsx) refresh separately from [loaded record queries](../apps/web/lib/use-records.ts). An open page can retain a loaded record until refetch. Hosted access, revocation freshness and real callback checks remain outside R1. |
| P1.1 Evidence and denominator labels needed review | The [local builder](../scripts/local-research.py) projects successful traces and partial policy windows. The [study viewer](../apps/web/components/studies.tsx) labels local runs as approved. R1 preserves selected metrics and excludes failed, interrupted and errored runs from preparation. Broader label and denominator work remains R3. |
| P1.2 Experiment sorting and counts had page limits | The [study viewer](../apps/web/components/studies.tsx) filters and sorts portions of a fetched page. The [index](../apps/web/components/catalog.tsx) derives some counts from a bounded fetch. The public study count fits within one page today. Global sorting and counts remain R3. |
| P1.3–P1.5 Navigation and analysis had limited scope | The [evidence components](../apps/web/components/evidence.tsx) display seed and difficulty without all requested filters. The matched-condition view queries the local scripted-reference study only. The brief’s project-specific analyses are proposed enhancements and remain R3. |
| P1/P2 Presentation and performance | The baseline has source-count panels, distinct environment internals and an active graph step indicator. The proposed project, trajectory and accessibility refinements remain R4. The [static audit](../scripts/audit-static.mjs) checks output size and known sentinels. Hosted performance and production OAuth were outside the local review. |

## R1 implementation and audit

- The [preparation module](../ingest/src/explorer_ingest/review.py) checks a selection against the exact snapshot SHA-256. It copies the approved fields, checks projected dependencies and computes exact file digests. Preparation outputs a local audit report with selected, blocked, omitted and candidate counts. It creates no digest approval.
- The [versioned contracts](../packages/contracts/v1.1/README.md) distinguish public source revision, recorded checkout, snapshot, logical source artifact, protocol and projection version. The viewer renders those reviewer-safe receipts and labels the bounded membership subset.
- The [migration](../supabase/migrations/20261201000200_review_releases.sql) preserves manifest 1.0 compatibility, binds each snapshot ID to one SHA-256 in its collection, and records exact corrections. A correction must include active dependents that would otherwise retain a retired link. Old manifest verification returns its original rows.
- The generated synthetic fixture selects seven of nine local records. One selected task remains blocked by source QA. One task and one event were unselected. Of two attachment candidates, one was withheld. The export contains two tasks, two successful run summaries, one study, one dataset with two selected members, one artifact and two public dependencies. It contains nine records total. The checked-in catalog and real approval counts are unaffected.
- The synthetic fixture selection, manifest and reports are generated with the [operator runbook](operator-runbook.md#prepare-a-reviewer-release-offline). Real research bytes, live approval, push, publication and deployment were outside this work.

## Verification boundaries

The Python fixtures cover malformed selection, unsafe paths, missing dependencies, digest changes, withheld and pending cases, empty authorization, reproducibility and the explicit local approval gate. The PostgreSQL fixture runs inside a rollback-only transaction with synthetic rows and no network. It checks distinct snapshots for one checkout, exact retry, conflicting reuse, scoped correction, retained readback, stable aggregates and dependency closure. It uses minimal Storage catalog tables. Full Auth, Storage API and remote readback, real reviewer screenshots and hosted trace parity remain separate checks.

## Local test and browser results

| Check | Result |
| --- | --- |
| Python | 41 passed |
| Web lint, typecheck and unit tests | Lint and typecheck passed. Eight unit tests passed. |
| Chromium on loopback | Nine passed, including inspection of a synthetic dataset, task, successful run and their source receipts. |
| PostgreSQL | All [release assertions](../supabase/tests/review_release.sql) passed in a disposable container with networking disabled. The test transaction rolled back and the container was stopped. |
| Static export | The baseline and R1 each exported 97 files with zero flagged matches. Total bytes changed from 5,282,013 to 5,283,420. The build reported 258 kB of first-load JavaScript for the dataset route in both versions. |

Five fresh Chromium contexts per build opened the same dataset URL on loopback before loading any offline file. Median elapsed time through the empty state and font load was 451 ms on the baseline and 398 ms on R1. Median recorded requests, including prefetches, changed from 39 to 41. Median JavaScript resource bytes changed from 977,480 to 979,300. The runs were sequential and prefetch counts varied. These measurements describe the local comparison.

The baseline empty state and the R1 synthetic fixture screenshots are in the ignored QA folder at `.local/qa/r1-baseline-before.png` and `.local/qa/r1-after.png`. The R1 screenshot shows the approved subset and receipt after the synthetic offline file was opened. Local artifacts include the exact fixture, manifest, dry-run report and timing samples. No production build, hosted browser run, live conflict or quota queries, real release review, or external verification were performed.

## R2 through R5 follow-up

This branch starts from R1 commit `f46ef84`. Each milestone had a dedicated subagent. Integration used generated formatting fixtures, a separate loopback Supabase project and the checked-in public catalog.

### R2 · Hosted evidence parity

Local and hosted traces share a detail inspector. A separately authorized run-owned artifact binds the projection version, exact bytes, digest, owner, event count and sequence range. The first release caps an approved bundle at 2 MB and 500 events. Failed, interrupted and errored trajectories stay outside replay. OffSecGym still uses published descriptive definitions and aggregate data. Hosted datasets retain the 25-row option from the brief and display the authorized subset separately from the documented population. See the [reviewer trace contract and operating notes](reviewer-traces.md).

### R3 · Research analytical correctness

Evidence and date filters run before pagination in both data sources. Missing dates sort last with stable project and record ties. The viewer distinguishes missing measurements from zero, execution from evaluator disposition, and source status from trace coverage. Recorded comparisons require compatible variant groups, study, world, seed, route, evaluator, protocol and controlled configuration. Public study panels use the reported measures and preserve cohort context in CSV. A disposable PostgREST test compared both adapters across 80 synthetic studies, including null dates, duplicate IDs across projects, filtered counts and out-of-range pages. The corresponding PostgreSQL RLS ordering fixture also passed.

### R4 · Reviewer experience and performance

The index prioritizes actions and records available in the current source mode. Projects use a shared versioned registry and contextual navigation. Internals distinguish active phase from the selected component, support follow playback and use consistent diagram typography. Dataset controls and inspectors work in stacked mobile and two-pane desktop views. Route-level lazy loading separates the catalog, datasets, internals, studies and evidence screens. The browser checks cover keyboard and contrast at a zoom-equivalent viewport and diagram widths from 390 to 1440 pixels.

### R5 · Release verification

Committed batches and record retirements advance a collection-scoped evidence revision. Membership refresh reads that revision and replaces stale in-memory results when it changes. RLS continues to govern REST and Storage reads. A disconnected reviewer UI clears its current evidence. The loopback REST and Storage checks passed, as did the CLI exact-digest round trip and rollback-only release and revision assertions. Real hosting, OAuth, owner approval and distribution remain separate from the disposable checks.

The [release verification workflow](../.github/workflows/release-verification.yml) runs browser and integration checks with generated fixtures on pull requests to `main` and on manual dispatch. The [staging operator guide](deployment.md) covers the production callback and single-reviewer exercise. Hosted artifact checks inventory the exact files and validate the public configuration and report-only content security policy.

The production package audit initially reported 18 high and 3 critical advisories. Next.js and its lint configuration moved to 15.5.28, Zod to 4.6.6, and the lockfile now requires patched PostCSS and Sharp. The repeated `pnpm audit --prod --audit-level=high` passed with zero high or critical advisories, 18 moderate and seven low. [Next.js advisory](https://github.com/advisories/GHSA-2464-fhr4-w9xw), [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), [PostCSS advisory](https://github.com/advisories/GHSA-r28c-9q8g-f849), [Sharp advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w).

The audited authenticated export contained 102 files and 5,188,467 bytes with zero violations. Its two Chromium tests passed on loopback. They covered anonymous and unassigned access, an authenticated deep link, checksum failure and exact download, report-only CSP on the read-only editor, connection loss and recovery, and active task and trace revocation. The 60-event synthetic trace exercised a nonconsecutive call and result across pages. After the browser checks, the CLI verified all 70 records and both objects against the approved synthetic manifest.

## R2–R5 verification results

The final local static audit passed with 103 files and 5,251,778 bytes. Python passed 49 tests, web unit tests passed 17, static inventory tests passed four, and the local Chromium suite passed 27. The final localhost runs also covered the baseline release and new migrations, blocked cross-collection objects, malformed attachments, exact readback, and 80-study query parity. No controlled test used the real research snapshot.

The [comparison script](../apps/web/scripts/benchmark-review.mjs) used the same R1 formatting fixture and cold index and warm dataset paths in each build. Next.js reported 258 kB of first-load JavaScript for the R1 index and dataset routes and 220 kB for the candidate. Cold browser script transfer also fell across the four observations.

| Browser profile | Cold index time, R1 → candidate | Cold requests, R1 → candidate | Warm dataset time, R1 → candidate |
| --- | --- | --- | --- |
| Desktop light | 679 → 583 ms | 25 → 29 | 116 → 410 ms |
| Desktop dark | 443 → 588 ms | 39 → 31 | 75 → 410 ms |
| Mobile light | 6,946 → 6,448 ms | 19 → 21 | 617 → 961 ms |
| Mobile dark | 7,099 → 6,502 ms | 25 → 21 | 442 → 1,083 ms |

These are single observations per profile on loopback. The mobile profile used 4× CPU slowdown, 90 ms latency and 200 kB/s download throughput. The warm synthetic dataset transition was slower in all four observations. The 24 desktop and mobile light and dark screenshots and the raw browser timings are under the ignored `.local/qa/r2-r5-benchmark` folder.

The manual GitHub workflow passed syntax checks. Its test and audit equivalents ran locally. No production OAuth, live Pages origin, provider-side enforcement, or real reviewer approval was tested.
