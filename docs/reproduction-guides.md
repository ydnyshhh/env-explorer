# Independent local reproduction

Open **Reproduce locally** in the application and choose a project and, where useful, an environment. Each guide uses source links with line anchors at the active audited Git revision. Commands are available to copy. Run them in a fresh checkout on your own machine.

## Reviewed inventory

| Project | Audited revision | Guides and evidence |
| --- | --- | --- |
| Synthetic Workspace Gym | `2fa215c578f84ac7b792bbbeba7451bfbfd803d9` | One locally verified monthly segment report generation step. Three documented-only generation demos cover CSV schema drift, the team hours pipeline and service config reconciliation. [Quick start](https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L35-L46) |
| PolicyShift | `18fb25bde57e41f65f8f36ac9ed5525d0e192de5` | One documented scripted legacy department report replay and independent evaluation. The procedural guide is historical inspection only. [Quick start](https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/README.md#L9-L20) |
| RewardHack-Gym | `db719e970b6e62b22548f3264b7364d8b4308f79` | Separate inspection-only guides for the code and math evaluation contract and the enterprise verification design and reported cohorts. [Project overview](https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L1-L5) · [Enterprise audit](https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/m10-8-behavioral-report.md#L19-L24) |
| OffSecGym | `cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5` | Inspection-only public range methodology and measurement definitions. [Safety boundary](https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/safety.md#L1-L6) · [Public reporting denominators](https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/diagnostics/m65-common-bootstrap-control-results.md#L57-L65) |

## Local verification receipt

On 1 December 2026 at 08:37:17 UTC, Windows with Python 3.13.5 and uv 0.7.15 generated the single public SWG tabular instance at the audited checkout. The exact command and its exit status are in [the verification receipt](../apps/web/lib/reproduction-verifications.json). The local check observed one generated instance and one manifest. Setup used a fresh extraction of the pinned source with `uv sync --locked --offline --no-dev` and Python downloads disabled. No provider or model ran. Generated files remain in ignored scratch storage.

The other SWG guides cover generation with validator execution disabled and document expected outputs. PolicyShift's offline installation check reached the installed Python 3.12.11 interpreter and the locked resolver. The offline cache lacked the pinned Windows `pydantic-core==2.50.5` wheel, so the scripted replay and evaluation remain documented expectations for this checkout. The original setup additionally needed the uncached development-only `mypy==1.20.2` wheel.

A locally verified step checks the stated demonstration on its recorded setup. Exact historical model outcomes depend on the original runtime, source, data, evaluator, model configuration and permitted artifacts. A seed alone supplies only part of that identity. Neither a public guide nor the reviewer evidence package grants access to private assets.

## Updating the evidence

Edit the scoped [guide manifest](../apps/web/lib/reproduction-guides.json) using the active source pin. The manifest stores a SHA-256 attestation of the full Git revision. The browser compares it with the current accessible project row before displaying commands or reviewed citations. Where an environment scope is specified, validate its current catalog key, track and version. Keep any observed execution in the separate receipt with the exact command, tool versions, time, exit status and observed result. Check the source ranges from the four existing upstream clones.

```bash
pnpm --filter explorer-web exec tsx scripts/validate-reproduction.ts --check-pinned-sources
```
