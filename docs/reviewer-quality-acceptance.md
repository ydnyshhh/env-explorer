# Reviewer quality, kits and reproduction acceptance

This work is on local branch `codex/reviewer-quality-kits-reproduction` from `22c1c48934919b914f064f8ecde4cf9e0701a0da`. The existing collection, exact-digest approval, dataset membership and private Storage contracts apply. The implementation adds static routes, public evidence inventories, bounded JSON attachments, and offline CLI tooling. It requires no schema migration. [Implementation plan](reviewer-quality-plan.md)

## Evidence coverage

The quality source audit checked all 29 claims against exact Git pins. PolicyShift has nine, RewardHack-Gym eight, Synthetic Workspace Gym seven, and OffSecGym five. The rows distinguish methodology, a scripted population and published aggregate results. Dimensions without scoped evidence are shown as unverified. The gap table names absent held-out generalization, paired verifier and oracle outcomes, task-owned workspace bytes and task-level range evidence. [Source inventory and coverage](quality-evidence.md)

The reproduction inventory has nine guides. Synthetic Workspace Gym has four public generation guides, one of which ran at its exact pin and produced one workspace and a manifest. PolicyShift has a documented legacy scripted replay and a procedural inspection guide. The Windows offline cache lacked `pydantic-core==2.50.5`, so the legacy replay and evaluation are documented expectations. RewardHack-Gym has two inspection guides and OffSecGym has one. [Source pins, prerequisites and observed receipt](reproduction-guides.md)

## Synthetic kit

The verification fixture links two synthetic tasks and one run summary to seven content files totaling 3,864 bytes, including two visible text files and a separately approved QA attachment. The expected index SHA-256 is `92ba80f4da947c3f83fe86eae2215db66987021199c48c049670aaa6dcd139d5`. The Python verifier checked both the owner archive and the Chromium download against that digest. The Chromium ZIP is 8,769 bytes including the index, checksums and ZIP metadata. [Fixture and owner steps](reviewer-kits.md)

The owner builds a kit from an exact first-pass candidate, approves each requested attachment, and regenerates the final release candidate. A kit binds dataset membership, owners, current snapshots, formats, sizes and digests. Members are JSON, JSONL, CSV or text, including Markdown. The limits are 40 members, 10 MB of content, a 256 KB JSON index, 25 tasks and 100 run summaries. A complete trajectory requires separate approval and retains its existing caps. The browser rechecks authorization, hashes verified bytes and builds the ZIP only after the selected attachments are verified. [Format, verifier and limits](reviewer-kits.md#pack-and-verify)

## Verification

| Check | Command or evidence |
| --- | --- |
| JavaScript lint and types | `pnpm lint`, `pnpm typecheck` |
| Frontend contracts | `pnpm test` · 42 passed |
| Python ingestion on the existing Python 3.14.0 environment | `python -m pytest -q ingest/tests` · 101 passed |
| Static inventory regression suite | `node --test scripts/audit-static.test.mjs` · 6 passed |
| Source pin audits | `pnpm --filter explorer-web exec tsx scripts/validate-quality.ts --check-pinned-sources` and the corresponding `validate-reproduction.ts` command |
| Local and hosted-mode static exports | `pnpm build:local`, `pnpm --filter explorer-web build:integration`, `pnpm audit:static apps/web/out` and the integration audit of `apps/web/.integration-out` |
| Public and approved-offline Chromium | `pnpm test:browser` with the synthetic offline and trace fixtures · 46 passed, one hosted-only case skipped |
| Authenticated Chromium | `pnpm test:browser --workers 1` with the synthetic release and disposable API · five passed, two public/offline cases skipped |
| Disposable integration | Auth, REST, Storage, CLI publish and readback, trace release SQL, research queries, collection revision and PostgREST sort/paging parity |
| Dependency audit | `pnpm audit --prod --audit-level=high` found 7 low and 18 moderate advisories across the lockfile, with zero high or critical advisories. `fflate` 0.8.3 is MIT-licensed and its ZIP writer loads on demand. [Upstream release](https://github.com/101arrowz/fflate/releases/tag/v0.8.3) |

Desktop and mobile quality and kit screenshots are in the ignored `.local/qa/hosted-results/` directory. The [release workflow](../.github/workflows/release-verification.yml) generates the same synthetic fixture and invokes the verifier for its browser ZIP. Remote CI and production OAuth have not been exercised for this branch.

## Performance and capacity

Static build reports show 221 kB first-load JavaScript on feature routes, close to the reported 220 kB baseline. The final local inventory measured 126 files and 5,524,607 bytes. The authenticated integration export measured 125 files and 5,461,292 bytes. The largest file in each was 2,469,664 bytes. The measured assets fit the existing deployment budgets. [Deployment limits](deployment.md)

| Loopback operation, three Chrome samples per viewport | Desktop | 390 px viewport |
| --- | ---: | ---: |
| Cold index, new context and fonts ready | 730 ms | 648 ms |
| Warm navigation from index to quality table | 441 ms | 428 ms |
| Additional uncompressed quality JS transfer | 46,023 bytes | 47,379 bytes |
| Authenticated kit manifest after reload | 1,164 ms | 1,037 ms |
| Verified synthetic browser ZIP save | 768 ms | 507 ms |

The public desktop viewport was 1440 px and the authenticated desktop viewport was 1280 px. The kit timing includes the authorization and byte checks. The viewport comparison used the same workstation with no network shaping.

At the declared maximum, an index and 40 content files use up to 41 authenticated Storage reads for a fresh open and full download. Revalidation uses bounded metadata queries and downloads use two concurrent requests. Storage egress is up to 10,256,000 bytes for one full index and content read. Store-mode assembly can transiently retain the input bytes, ZIP array and output Blob, so allow roughly 30 MB for those buffers plus two active response buffers and browser overhead. These are code-level capacity estimates. The small fixture and loopback measurements do not establish production network performance. [Quota planning](deployment.md) · [Kit bounds](reviewer-kits.md#bounds-and-evidence-custody)

## Acceptance matrix

| ID | Evidence |
| --- | --- |
| Q01 | Both static exports include all three routes. Redirect and browser tests cover deep links and auth return paths. |
| Q02 | Public manifest and pinned source validators, including revision drift tests. [Quality tests](../apps/web/tests/quality.test.ts) |
| Q03 | Public methodology, scripted and aggregate rows, approved QA and release limitations. [Public browser](../apps/web/tests/browser/quality.spec.ts) · [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) |
| Q04 | Null, zero, not applicable, documented and unconfirmed status coverage. [Quality tests](../apps/web/tests/quality.test.ts) |
| Q05 | Exact eligible membership counting and explicit bounds for larger local sources. [Quality tests](../apps/web/tests/quality.test.ts) |
| Q06 | Scoped sources, cross-project rejection and exact version links. [Quality tests](../apps/web/tests/quality.test.ts) · [Public browser](../apps/web/tests/browser/quality.spec.ts) |
| Q07 | Anonymous and unassigned browser access, direct private REST and Storage denial, and cross-collection RLS checks. [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) · [RLS](../supabase/tests/access.test.mjs) |
| Q08 | Exact candidate and deterministic dry-run selection. [Kit ingestion tests](../ingest/tests/test_reviewer_kits.py) |
| Q09 | Withheld files, invalid scope, held-out tasks, and source-gate fixtures. [Kit ingestion tests](../ingest/tests/test_reviewer_kits.py) · [Hosted inventory](../scripts/audit-static.test.mjs) |
| Q10 | Final projection closure, dataset/task ownership, stale basis and exact byte checks. [Kit ingestion tests](../ingest/tests/test_reviewer_kits.py) · [Frontend contracts](../apps/web/tests/reviewer-kit.test.ts) |
| Q11 | Unsafe paths, aliases, collisions, unsupported extensions and archive limits. [Kit ingestion tests](../ingest/tests/test_reviewer_kits.py) · [Frontend contracts](../apps/web/tests/reviewer-kit.test.ts) |
| Q12 | Authenticated file list, preview and exact download. [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) |
| Q13 | The browser archive's exact members and manifest pass offline verification. [Release workflow](../.github/workflows/release-verification.yml) |
| Q14 | Tamper, cancellation, sign-out and revocation exercise the same kit workflow. [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) |
| Q15 | The read-only verifier rejects altered and oversized input, archive aliases and undeclared entries. [Kit ingestion tests](../ingest/tests/test_reviewer_kits.py) |
| Q16 | Public and offline states and static inventory checks. [Public kit browser](../apps/web/tests/browser/reviewer-kits-public.spec.ts) |
| Q17 | Pinned-source and scope validation, copy controls and separate observed receipts. [Reproduction tests](../apps/web/tests/reproduction.test.ts) · [Browser](../apps/web/tests/browser/reproduction.spec.ts) |
| Q18 | Offline SWG generation and inspection-only restricted scopes. [Reproduction tests](../apps/web/tests/browser/reproduction.spec.ts) |
| Q19 | Four viewport widths, light and dark modes, reduced motion, keyboard inspection and scroll bounds. [Quality browser](../apps/web/tests/browser/quality.spec.ts) · [Reproduction browser](../apps/web/tests/browser/reproduction.spec.ts) · [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) |
| Q20 | Static inventory and QA and kit sentinel checks. [Inventory tests](../scripts/audit-static.test.mjs) |
| Q21 | Current collection revision invalidation and direct revoked Storage denial. [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) · [Collection revision SQL](../supabase/tests/collection_revision.sql) |
| Q22 | Both static inventories, bounded estimates and desktop/mobile-width loopback measurements. See performance above. |
| Q23 | Synthetic walkthrough from environment to anatomy, QA, kit, archive verification and local reproduction. [Hosted browser](../apps/web/tests/browser/hosted-reviewer-kits.spec.ts) · [Workflow](../.github/workflows/release-verification.yml) |
| Q24 | Synthetic loopback verification and one benign public SWG generation. No real evidence release, provider execution, production grant or deployment. |

## Real collection readiness

The pinned public methods, environment descriptions and aggregate studies are accessible in public mode. This implementation used no real research inventory or approval selections. PolicyShift M17 source gates still apply, RewardHack task and paired outcome evidence needs owner-authorized selections, and real SWG inline previews depend on individually approved visible files. OffSecGym remains descriptive and aggregate only. Before real release, the owner must choose the evidence, confirm data rights, approve the exact final digest and verify the intended staging setup, OAuth callback and reviewer identity. [Owner runbook](operator-runbook.md) · [Deployment](deployment.md)
