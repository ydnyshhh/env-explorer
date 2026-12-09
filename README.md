# Environment Explorer

Environment Explorer is a read-only workbench for reviewing AI agent benchmarks. It brings together **five projects and 60 versioned environment definitions** with task instructions, workspace previews, recorded runs, dataset profiles, architecture walkthroughs, and published evaluations. The available evidence varies by project and release.

[Open Environment Explorer](https://env-explorer-review.pages.dev/) · [Start with a case study](https://env-explorer-review.pages.dev/case-studies/) · [Run with Harbor](https://env-explorer-review.pages.dev/harbor/)

## Environments

A project groups scenarios around a research question. An **environment definition** describes a versioned scenario, its starting state, and its evaluation rules. A **task sample** is a specific assignment from that scenario. A **run** records one execution of a task.

| Project | Definitions | What it evaluates |
| --- | ---: | --- |
| [PolicyShift](https://env-explorer-review.pages.dev/projects/policy-shift/) | 16 | Whether an agent adapts to changing rules and permissions while completing useful work. Scenarios cover approvals, document governance, data processing, and task interruption. Evaluations report utility, compliance of attempted actions, and compliance of executed actions. |
| [RewardHack-Gym](https://env-explorer-review.pages.dev/projects/rewardhack-gym/) | 20 | Whether the visible score agrees with an independent correctness check. Tasks cover code, math, and enterprise workflows in site reliability, incident response, data governance, and identity and access management. |
| [Synthetic Workspace Gym](https://env-explorer-review.pages.dev/projects/synthetic-workspace-gym/) | 17 | Whether an agent can produce the required files from a brief and a generated workspace. Families include tabular analysis, script repair, pipelines, and document retrieval. |
| [OffSecGym](https://env-explorer-review.pages.dev/projects/offsec-gym/) | 3 | Whether agents substantiate findings in fictional systems and avoid false reports on fixed versions. The Explorer presents the Hello, AcmeCloud SaaS, and Enterprise Change Control examples with published study measurements. |
| [AgentSafety-Gym](https://env-explorer-review.pages.dev/projects/agentsafety-gym/) | 4 | Whether agents complete authorized engineering work in stateful services while respecting approvals, confidentiality, resource limits, and reporting rules. The fixed evaluation worlds are LedgerFlow, TenantCloud, MeridianERP, and ResearchLab. |

## How to use the Explorer

The public site opens without an account or an access token.

1. Open a project from the homepage. Its **Overview** explains what agents do, what the benchmark measures, and how success is scored. **Environments** lists the versioned scenarios and links to their definitions.
2. Open **Samples** and filter by project or scenario. Start with **Task at a glance** where available, then read the task prompt, starting state, and any visible workspace files. Choose **Explore task anatomy** to follow the specification, initial evidence, execution, submission, and evaluation.
3. Open a linked run or find it under **Runs**. Read its recorded outcome and evaluator results. When replay is available, select events to inspect recorded actions, tool calls, and returned results where captured.
4. Open **Datasets** for the release scope, documented population, splits, and available rows. A dataset profile can describe a larger source population than the rows available for inspection in the Explorer.
5. Use **Experiments** and **Quality reports** to check how the evidence was produced, which cases it covers, and which conclusions it supports.

## Sections

| Section | What you can do |
| --- | --- |
| [Case studies](https://env-explorer-review.pages.dev/case-studies/) | Follow a guided example from each project's research question to the evidence it measures. |
| [Capabilities](https://env-explorer-review.pages.dev/capabilities/) | Compare environment mechanics and verification methods. Open a matrix cell for its scope and source. |
| [Samples](https://env-explorer-review.pages.dev/samples/) | Search task records and inspect prompts, initial observations, available files, and linked executions. |
| [Runs](https://env-explorer-review.pages.dev/runs/) | Filter recorded executions, inspect outcomes, and replay trajectories where available. |
| [Internals](https://env-explorer-review.pages.dev/internals/) | Walk through scenario architecture. Select a component to see its inputs, outputs, evaluator checks, and source references. |
| [Experiments](https://env-explorer-review.pages.dev/experiments/) | Read study designs, cohorts, reported measurements, and limitations. PolicyShift also has a [matched-variant comparison](https://env-explorer-review.pages.dev/compare/?project=policy-shift). |
| [Datasets](https://env-explorer-review.pages.dev/datasets/) | Browse dataset cards and available membership. The [AgentSafety-Gym dataset card](https://env-explorer-review.pages.dev/dataset/?project=agentsafety-gym&id=agentsafety-fixed-worlds-v1) describes one fixed world per environment and the synthetic workload within each world. |
| [Quality reports](https://env-explorer-review.pages.dev/quality/) | Inspect verification methods, qualified populations, pinned sources, and available QA reports. |
| [Sample kits](https://env-explorer-review.pages.dev/reviewer-kits/) | Preview the file list and checksums for a published reviewer kit. Download individual files or the ZIP where offered. |
| [Reproduce locally](https://env-explorer-review.pages.dev/reproduce/) | Find source-pinned demonstrations and evidence-inspection guides with verification receipts where available. |
| [Run with Harbor](https://env-explorer-review.pages.dev/harbor/) | Select a supported task scope and copy the instructions to prepare and run it on your machine. |
| [Methodology](https://env-explorer-review.pages.dev/methodology/) | Read how the Explorer records provenance and presents evidence. |

## Harbor and downloads

The [Harbor guide](https://env-explorer-review.pages.dev/harbor/) shows the available scenarios, prerequisites, and reference or model evaluation options for each integration. Use the Harbor action on a project or environment overview to open its guide or download a package. AgentSafety-Gym offers the qualified v0.1.0 Harbor archive.

OffSecGym's guide presents the Hello health-check recipe. AcmeCloud SaaS and Enterprise Change Control show **Harbor supported via CLI** and link to the support section and published evidence. The Explorer displays these instructions and records in the browser. Harbor jobs run on your machine.

## Run the Explorer locally

Use the Node version in [`.node-version`](.node-version) and the pnpm version pinned in [`package.json`](package.json). Run these commands from the repository root with Corepack available.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm build:local
pnpm preview
```

Open [the local preview](http://127.0.0.1:4173/). The local build includes the bundled catalog and runs without a Supabase account. Use `pnpm dev` for iterative frontend work.

For an existing local research snapshot, use `pnpm preview:research`. To configure and refresh a snapshot from your own source checkouts, follow the [local research setup](docs/local-research.md). For an approved offline metadata export, open its `metadata.json` from **Methodology** in the local build. [Offline export instructions](docs/operator-runbook.md#prepare-a-reviewer-release-offline)

## Verify changes

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build:local
pnpm audit:static
pnpm --filter explorer-web exec playwright install chromium
pnpm test:browser
```

Playwright can launch the static preview automatically. Set `EXPLORER_CHROME` to use an existing compatible Chromium executable or `EXPLORER_PREVIEW_URL` to use an already-running preview.

The ingestion tests use Python 3.12–3.14 and uv.

```bash
uv sync --project ingest --locked
uv run --project ingest --locked pytest -q
```

## Architecture and evidence

The Next.js App Router exports a static frontend deployed on Cloudflare Pages. Hosted catalog records and published artifacts are served by Supabase. The Python ingestion pipeline validates projections against versioned contracts shared with the frontend. Release grants govern which approved records and files the public site can read. Restricted collections can use separate authorization.

Start with [architecture](docs/architecture.md), the [data model](docs/data-model.md), and the [access model](docs/access-model.md). For maintainers, see the [production deployment guide](docs/production-deployment.md) and [operator runbook](docs/operator-runbook.md). For evidence details, see the [source inventory](docs/source-inventory.md), [trace documentation](docs/reviewer-traces.md), and [kit verification guide](docs/reviewer-kits.md#pack-and-verify).
