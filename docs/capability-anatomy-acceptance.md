# Capability matrix and task anatomy acceptance

Implementation began at `7b37a821a33c584436b8a36f17d498430e54ba92`, which has the same source tree as the feature branch's base on `main`, `f5f50bc0be85aa378a42deb12c8e7d34cd85d252`. The brief's reference commit `680ec5e8585dc10f4c81dcbf7a9b91fb457ecd57` is an ancestor.

## Implementation

| Area | Files and responsibilities |
| --- | --- |
| Capability data and source audit | `apps/web/lib/capability-evidence.json` records project and scoped claims. `apps/web/lib/capabilities.ts` validates the format and classifies visible projects after a revision check. `apps/web/scripts/validate-capabilities.ts` verifies the catalog join during static builds and can audit line ranges in the local source checkouts. `docs/capability-evidence.md` records citations, definitions and exclusions. |
| Capability route and navigation | `apps/web/app/capabilities/page.tsx` and the capability matrix component and CSS module provide the route, filters, technical characteristics and evidence inspector. `screen.tsx`, `shell.tsx`, `command-palette.tsx`, `catalog.tsx` and `routing.ts` connect the route to browse, auth return, project and environment navigation. `/compare/` remains the recorded PolicyShift comparison. |
| Task anatomy | `evidence.tsx` mounts the lazy section in `/task/`. `task-anatomy.ts` resolves version-exact evidence and stage contracts. The task anatomy component and CSS module render the lifecycle. `workspace-file-preview.tsx` and `run-measurements.tsx` share the read-only file view and metric presentation with existing screens. |
| Verification | The capability and anatomy unit and browser specs cover the new routes. Hosted browser checks share a synthetic fixture setup. `ingest/tests/test_review_trace.py` can generate an exact-version fixture with separately selected workspace files, a partial trace and 27 linked runs. The static inventory covers the new route and checks for withheld fixture content. The reviewer workflow runs both offline and authenticated browser checks. |

The audit recorded nine capability definitions, nine technical properties, 51 capability claims, and 43 technical characteristics. The 36 project claims include 17 core, 10 partial, seven not primary and two unverified. The 15 narrower claims include 10 core and five not primary. The 36 project-level technical characteristics include 35 documented and one unverified. All seven narrower technical characteristics are documented. See the evidence inventory for the 68 pinned line anchors. [Capability evidence](capability-evidence.md)

The browser manifest contains source-reviewed descriptive content and one-way revision attestations. The hosted catalog exclusion and static audits remain active. Citations use the exact visible source revision after the attestation matches. Project and environment access follows the existing collection queries. Task anatomy uses the current schema, with no migration or new publication mechanism.

## Actual local evidence coverage

These counts come from the ignored loopback snapshot. The tested browser and PostgreSQL reviewer releases used generated fixtures. Counts describe the available corpus. Each task can show only its own exact links.

| Project and track | Local attachment to anatomy |
| --- | --- |
| PolicyShift legacy v1 | 12 tasks with 12 exact linked complete run projections. Local evidence can show versioned workflows and recorded evaluation. |
| PolicyShift procedural v2 | 12 tasks with 12 exact linked complete and 12 exact linked partial run projections. Additional study-level run records without an exact task link are excluded from the task inspector. Pending M17 release gates remain active. |
| RewardHack-Gym code/math | The pinned output contract is documented. The current loopback snapshot has no exact code/math task record. A synthetic projected task exercises this track's UI separately from enterprise. |
| RewardHack-Gym enterprise | 24 local tasks with 81 exact linked runs, including 35 complete and 46 unavailable trace projections. Study runs without exact task links stay outside task anatomy. |
| Synthetic Workspace Gym | 393 local tasks and 391 exact linked run records, including 184 complete trace projections. Three tasks have visible-file previews, totaling 17 files. The 390 Prime tasks supply no separate workspace previews. |
| OffSecGym | Public descriptions and published aggregates. The loopback snapshot has no instance task or run records for this project. |

The final-state inspector shows the expected submission and a confirmed disposition from the selected run where present. Exact run-owned final artifact contents and comparable state snapshots are unavailable in the existing projection. An actual task prompt, initial observation, individual grade, reference replay and study aggregate retain separate evidence labels.

## Verification results

| Check | Result |
| --- | --- |
| Source anchors | All 68 references resolved and had valid line ranges at their exact four Git pins. |
| Frontend | ESLint and strict TypeScript passed. All 28 unit and contract tests passed, including 10 new cases for the matrix and anatomy. |
| Ingestion | All 69 Python tests passed. The anatomy fixture projects one approved workspace file from two candidates and preserves the summary-only and held-out rules. |
| Static export | All five audit unit tests passed. The local build exported 110 files and 5,362,014 bytes. The authenticated loopback build exported 109 files and 5,298,703 bytes. Both audit reports found zero violations. |
| Public and offline Chromium | 37 passed, with the hosted-only case skipped. Matrix coverage includes 390, 640, 768, 1280 and 1440 px, keyboard, light and dark modes, and zero scoped axe findings at 390 and 640 px. The 640 px viewport is the reflow equivalent of 200% zoom on a 1280 px viewport. |
| Authenticated Chromium | Four passed, with the two offline-only cases skipped. Verified signed-out deep links, unauthorized identities, authorized scope, initial file selection, held-out gating, active revocation, and requests invalidated on sign-out. |
| Disposable Supabase | REST and Storage access tests, idempotent CLI publication, exact readback, four rollback SQL checks and 80-study PostgREST parity passed. The synthetic anatomy release verified all 101 metadata records and both objects. |

These runs used local Chromium and loopback infrastructure. The branch workflow is wired to run the same new specs. Production hosting and OAuth were outside these runs.

On the pushed feature revision `3edcec4cc27873683915d24e53481f40235108ba`, the full GitHub reviewer workflow passed both the browser and disposable authenticated integration jobs using synthetic fixtures. [GitHub reviewer verification](https://github.com/ydnyshhh/env-explorer/actions/runs/46596091363)

A separate Chromium smoke check opened the running loopback matrix and an existing local SWG task. The initial-state inspector showed all three expected visible workspace files. The check captured no real evidence in screenshots or test artifacts.

Local screenshots are under `.local/qa/capability-anatomy/screenshots/`. The set covers the desktop matrix, dark mobile scrolling, selected evidence, technical characteristics, an approved synthetic workspace, a summary-only run, a missing final artifact and dark mobile anatomy. The screenshot folder is ignored by Git.

## Performance

Next reported 220 kB of first-load JS for the index, capability route and task route in both static modes. Chromium measured a cold index load in a fresh context, a warm navigation from the index to the rendered capability table, and a warm anatomy mount from an already open synthetic task. Runs used the same local Chrome over loopback with reduced motion and light mode. Three runs per build and width produced the medians and ranges below. Widths describe the viewport and use the same workstation and network conditions.

| Action | 1440 px | 390 px |
| --- | --- | --- |
| Cold index, before | 636 ms (583–861) | 568 ms (552–1,072) |
| Cold index, after | 598 ms (578–689) | 595 ms (545–606) |
| Warm capability table | 437 ms (400–474) | 410 ms (388–415) |
| Warm anatomy mount | 384 ms (369–404) | 365 ms (349–375) |

The cold-index ranges overlap at both widths. The warm capability navigation transferred about 72 KB of JavaScript and the anatomy mount about 17 KB. The local static export increased from 5,253,537 to 5,362,014 bytes. Raw measurements and the local harness are in `.local/qa/capability-anatomy/`.

## Release boundaries

Real reviewer evidence requires the existing source and exact-digest approval workflow. The offline held-out and workspace-file checks apply only to the data in the current source, and the hosted record and Storage policies still decide access. The production OAuth callback and Pages origin remain subject to their existing release verification. [Reviewer guide](reviewer-guide.md) · [Operator runbook](operator-runbook.md)

## Review follow-up

- Task Anatomy reads explicit native submission outcomes for SWG and RewardHack. Explicit dispositions and termination records take precedence. Scores and grade validity remain separate.
- The local demonstration dataset contains 12 SWG training workspaces, three per family, and 73 original initial files. Native reference validation ran on scratch copies. The ignored local receipt binds the selected input bytes and manifests to the pinned generator and split policy.
- The capability inventory now contains 57 claims and 47 technical characteristics across 81 pinned source anchors. The additions cover six family claims and four technical characteristics with exact environment matches.
- All 1,678 local M17 action receipts were compared with their exact ledger digests and source rows. Each receipt identifies its checkout, assignment, tick and line separately from the run summary's assignment ledger.
- Run-owned before-and-after files still require separate approval. Task Anatomy continues to show the recorded submission status and availability of final contents separately.

The follow-up passed 31 frontend tests, 73 Python tests, five static audit tests, 38 public and offline Chromium tests, and four authenticated Chromium tests. The authenticated loopback release verified all 101 synthetic records and both objects. Both static audits reported zero violations. The builds reported 220 kB of first-load JavaScript for both feature routes. The live loopback smoke check opened one visible workspace per family, an explicit submitted run and a matched M17 action receipt.
