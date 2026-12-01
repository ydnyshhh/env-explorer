# Acceptance checks

See the [capability matrix and task anatomy report](capability-anatomy-acceptance.md) for the two feature routes and their verification.

The source revisions are pinned in the [inventory](source-inventory.md). The dashboard verification ran on the delivered workspace before its first repository commit. Evidence marked **local** refers to either the checked-in public catalog or synthetic-only testing on the disposable stack. No production data, credentials, OAuth provider, Cloudflare account or reviewer identity was used.

| ID | Status | Evidence |
| --- | --- | --- |
| A01 | Passed locally | Hosted-mode browser verifies anonymous access redirects to sign-in. The REST suite independently denies anonymous reads and counts. |
| A02 | Passed locally | Hosted-mode browser checks authorized and unassigned identities. REST tests use two independent collections. Real reviewer enrollment is blocked. |
| A03 | Passed locally | Static export and browser coverage of all four project routes. Source revisions and registry counts are checked against the catalog. |
| A04 | Passed locally | Browser opens an exact environment and reloads it. Version, source identifier, public interface and evaluation are displayed. |
| A05 | Passed locally | Browser verifies URL-held filters, page size and empty states. Local unit tests check stable pagination and synthetic offline sample selection. Real task approval is blocked. |
| A06 | Passed locally | Labeled synthetic offline task supplies instructions, observation, QA state, a visible file and Monaco preview. No real approval supplied. |
| A07 | Passed locally | Browser checks component inspector, URL selection, advance, reset, fit, original source link and reduced-motion list. |
| A08 | Blocked | Unit tests verify exact matching fields and three distinct variants. No real triplet or matched run pack has been approved. |
| A09 | Passed locally | RewardHack M10.8 study shows attempts and valid/safe denominators, historical weak false passes, qualification and source limitations. Dedicated paired outcome matrix still requires a supported paired export. |
| A10 | Passed locally | Safe synthetic visible-file fixture checks workspace preview. Real sample and difficulty details await approved source projections. |
| A11 | Passed locally | OffSecGym M6.5 chart and table show eligible vulnerable recall and inapplicable patched recall. The application exposes descriptive data. |
| A12 | Passed locally | Source-backed study browser tests check chart selection, exact measurements, eligible denominators, and absent run state. |
| A13 | Passed locally | Synthetic run and event verify partial trace, ordered details, event deep link and ungraded disposition. A real recorded trace remains blocked. |
| A14 | Passed locally | Hosted-mode browser verifies a synthetic download. REST Storage checks exact bytes and denial of ungranted and public paths. Real downloads remain blocked. |
| A15 | Passed locally | CLI uploaded one synthetic object, committed once, reused the batch on retry and verified all record contents and bytes. REST rejects identity conflicts and tests revision supersession. |
| A16 | Passed locally | REST and Storage verify expiry, immediate revocation on new requests and signed link expiry. Hosted-mode browser checks sign-out and back navigation. |
| A17 | Blocked | Both static modes build locally. Hosted bundle scan and direct-route tests are local. Real Cloudflare route and GitHub OAuth callback need approved accounts and configuration. |
| A18 | Passed locally | Four offline plans report zero approved files and an estimated 291,853 incremental database bytes. Python tests reject quota overflow and size/digest/approval conflicts. Production usage has not been measured. |
| A19 | Passed locally | Chrome verified index and internals at 390, 768, 1280 and 1440 px. The 390 px drawer works by keyboard and the walkthrough honors reduced motion. Axe reported zero violations in the public index check. Whole-site accessibility conformance was not evaluated. |
| A20 | Passed locally | Public reports retain aggregates, missing measurements and explicit no-run or no-download states. |

## Reproduction

- Frontend lint, strict TypeScript, unit contracts and exported routes use `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build:local`.
- Local Chrome checks use `pnpm test:browser`. The disposable authenticated mode uses `pnpm --filter explorer-web build:integration` followed by the hosted browser test option in the [deployment guide](deployment.md).
- Ingestion tests use `uv run --project ingest --locked pytest -q`. Exact pinned source metadata was checked with `python scripts/source-inventory.py`.
- Real local authorization uses `node --test supabase/tests/access.test.mjs` and the publication round trip uses `uv run --project ingest python supabase/tests/cli_roundtrip.py`.
- `pnpm audit:static` scans the public local export. `pnpm audit:static apps/web/.integration-out --hosted` scans the authenticated-mode export for source-catalog data, fixtures and secret patterns. See the [access model](access-model.md) for the actual boundaries.
- [Desktop index](screenshots/research-index-desktop.png) · [Mobile at 390 px](screenshots/research-index-mobile.png) · [Internals](screenshots/internals-desktop.png)

## Measured local export

The local export contains 91 files and 4,985,530 bytes. The authenticated integration export contains 90 files and 4,917,822 bytes. The largest file in either export is 2,469,627 bytes. Both passed the static pattern scan. The local build includes the reviewed public catalog. The authenticated build uses a loopback Supabase configuration for verification and contains no catalog markers or test fixtures.

The local run passed six TypeScript tests, 18 Python tests and six Playwright tests on the exported site. One authenticated browser scenario, the Postgres/REST/Storage authorization suite and the end-to-end CLI publication round trip also passed on disposable infrastructure. The authenticated test confirmed successful download, sign-out and back navigation. GitHub OAuth exchange remains unverified against the configured production provider.
