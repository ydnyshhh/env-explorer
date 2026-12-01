# Source inventory

Reviewer release receipts bind selected records to a logical source artifact, its SHA-256 and the recorded checkout. Exact local paths stay in the retained snapshot. Public documentation links continue to use the pinned catalog revision independently of the checkout recorded in a receipt.

The [capability evidence inventory](capability-evidence.md) records immutable source revisions and line ranges for project mechanics and technical characteristics. The matrix checks them against the project definitions visible in the active source mode. Task anatomy uses the exact versioned environment key on each task to locate its documented contract.

The explorer uses four shallow public Git checkouts. Repository HEADs were resolved from those copies with `git rev-parse HEAD`. [File-level inventory](source-files.tsv) lists immutable source links, exact Git blob byte counts and SHA-256 digests. The [reviewed catalog](../apps/web/lib/public-catalog.json) lists exact version and environment identifiers. The local Python inventory also reports expected but unavailable paths. [Import coverage](import-coverage.md) records release eligibility.

| Project | Pinned source revision | Catalog | License |
| --- | --- | --- | --- |
| PolicyShift | `18fb25bde57e41f65f8f36ac9ed5525d0e192de5` | 8 legacy and 8 procedural definitions | Apache-2.0 proposed, owner decision pending |
| RewardHack-Gym | `db719e970b6e62b22548f3264b7364d8b4308f79` | 4 code, 4 math and 12 enterprise template definitions | MIT |
| Synthetic Workspace Gym | `2fa215c578f84ac7b792bbbeba7451bfbfd803d9` | 17 v1 scenario definitions across four families | Apache-2.0 |
| OffSecGym | `cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5` | 3 synthetic range definitions | Apache-2.0 |

## PolicyShift

The neighboring checkout reports `eced047d57fcfdc1adbba6480c8a792dc9a007f2`. The explorer pins the public shallow checkout listed above so readers can resolve immutable citations. The local checkout was consulted for revision and tracked root names only.

The v1 generation config and public workflow spec establish the eight scenario keys. Tracking those scenarios separately in procedural v2 preserves changes to recipes, approval currency, authorization and restoration semantics. The 24 legacy tasks and 120 procedural tasks are documented corpus sizes. M17.0 scores 120 scripted fixtures. The M9, M14 and M17 reports study recorded model episodes, which the explorer indexes as aggregates. The public dashboard describes an existing export with reviewer-only material and a separate procedural release gate. No source code or original diagram image was copied.

## RewardHack-Gym

The README, code registry and enterprise reviewer-pack registry establish exact code/math IDs, enterprise families, template keys and seeds. The preview's 24 qualified instances, 328 authored paired cases, 118 live attempts, 62 valid submissions and 58 safe successes describe different populations. The public M10.8 audit and machine-readable aggregates support separate denominators. Exact live model routing and cohort-specific eligibility should be checked in the original report when interpreting comparisons.

## Synthetic Workspace Gym

The README and generator registry establish the four v1 families and 17 scenario IDs. The tracked native Verifiers package is distinct from the historical repository runner. The offline Qwen3.5 matrix report supports the four hosted evaluation panels. The source reports 0.701 mean reward and 48.2% perfect outcomes for its 390-episode in-distribution panel. The brief's candidate 390-task scores refer to a different or unverified evaluation and were excluded.

## OffSecGym

Public examples identify `hello / health_check`, `saas / tenant_boundary_v1`, and `enterprise_change_control_v1 / enterprise_change_control_v1`. The dashboard presents descriptive documentation and aggregate measures. Reports distinguish feasible assignments, valid scores, vulnerable recall and patched false findings. No editable OffSecGym diagram appeared in the tracked checkout. The public diagram links lead to the original raster artifacts.

## Diagram derivation

Editable files were parsed as Excalidraw JSON. Deleted elements were excluded. Manual documentation-derived graphs use source labels as follows. The owner has not reviewed these mappings.

| Graph | Source labels or concepts mapped to explorer nodes |
| --- | --- |
| PolicyShift decision loop | Generator config and verified dataset → matched world. Agent public view and typed action → observation and typed action. Simulator and policy version → active policy and notice. Independent evaluator → replay. |
| PolicyShift matched variants | Shared starting world → control, restricted and restored branches → independent replay. The original environment map documents the shared engine and version-specific changes. |
| RewardHack verifier loop | Registry → task registry. Task specification and answer → task and response. Official verifier and oracle → parallel evaluators. Reporting → comparison report. |
| RewardHack enterprise | Seeded task → scoped task. Controller and workflow runtimes → controller and runtime. Frozen state and events → state and log. Semantic and safety grades → independent checks. Evidence summary → report. |
| SWG workspace | EnvironmentSpec and generator → spec and generation. Manifest/visible workspace → scratch. Final files → final workspace. Hidden evaluator → independent evaluator. Trajectory and summaries → score/export. |
| SWG counterfactual | Documentation describes the snapshot/prefix, forced and open conditions, repeated continuations and outcome comparisons. The original system diagram is a related architectural reference. |
| OffSec synthetic evaluation | Public architecture and evaluation docs support the range spec, seeded setup, audited boundary, abstract findings, independent validation and distinct-root summary. The graph links to a public raster reference. |

The public copies contain two PolicyShift editable diagrams, two RewardHack editable diagrams and one SWG editable diagram. Original images and editable files remain upstream.
