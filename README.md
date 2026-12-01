# Environment Explorer

A read-only research workbench for PolicyShift, RewardHack-Gym, Synthetic Workspace Gym and OffSecGym. Browse 56 versioned environment definitions with scenario walkthroughs, 14 documented studies and six dataset profiles from pinned public revisions. OffSecGym includes three documented range examples and 40 published study measurements.

Open **Capabilities** at `/capabilities/` to compare source-cited environment mechanics and verification methods. From an accessible task, choose **Explore task anatomy** to inspect its specification, initial evidence, linked execution, submission and evaluation.

Use **Quality reports** to inspect pinned methodology, qualified populations and approved QA. Open **Sample kits** to preview and save approved files in an authenticated collection. **Reproduce locally** links to documented demonstrations and evidence-inspection guides.

![Environment Explorer research index](docs/screenshots/research-index-desktop.png)

[Mobile index](docs/screenshots/research-index-mobile.png) · [Internals walkthrough](docs/screenshots/internals-desktop.png)

## Run locally

Use Node 22.23.5, pnpm 10.30.3 and Python 3.12–3.14 with uv. Install from the lockfiles.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm build:local
pnpm preview
```

Open [the local preview](http://127.0.0.1:4173/). For iterative frontend work use `pnpm dev`. To review approved metadata offline, run the export command in the operator runbook and open its `metadata.json` on the Methodology page of the local build.

## Review local research data

Use `pnpm preview:research` to open the explorer with the ignored local snapshot. The dataset viewer pages through the selected workspace validation export. Task anatomy uses the same local evidence and displays its availability by stage. [Local research setup and source coverage](docs/local-research.md)

## Verify

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm audit:static
pnpm --filter explorer-web exec playwright install chromium
pnpm test:browser
uv sync --project ingest --locked
uv run --project ingest --locked pytest -q
```

The Playwright configuration serves the static export if the preview is not running. You can set `EXPLORER_CHROME` to an existing compatible Chrome executable and `EXPLORER_PREVIEW_URL` when using a different loopback port.

## Architecture and evidence

Next.js App Router exports a static site. React, strict TypeScript, Tailwind, Lucide, TanStack Table, Recharts, a small SVG architecture renderer and lazy read-only Monaco power the interface. Hosted mode reads authenticated Supabase projections behind collection RLS. The local Python pipeline validates exact bytes and records against shared Zod, JSON Schema and Pydantic contracts. Cloudflare Pages Free is the planned host. No source services, source executables or model providers run as part of the explorer.

- [Source inventory](docs/source-inventory.md) and [import coverage](docs/import-coverage.md)
- [Capability evidence and classification rules](docs/capability-evidence.md)
- [Quality evidence](docs/quality-evidence.md), [reviewer sample kits](docs/reviewer-kits.md) and [local reproduction guides](docs/reproduction-guides.md)
- [Architecture](docs/architecture.md), [data model](docs/data-model.md) and [access model](docs/access-model.md)
- [Geist design foundations and interaction patterns](DESIGN.md)
- [Production deployment](docs/production-deployment.md), [operator runbook](docs/operator-runbook.md) and [reviewer guide](docs/reviewer-guide.md)
- [Acceptance checks](docs/acceptance.md) and [milestone reports](docs/milestone-reports.md)

Hosted deployment, production OAuth, owner approvals, real reviewer grants and restricted source artifacts require owner action. Pricing and free-tier limits should be checked before deploying. [Supabase pricing](https://supabase.com/pricing) · [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
