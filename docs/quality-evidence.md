# Quality evidence

The Quality and qualification page presents a check with its method, eligible population, status, result, source and limitations. A row describes the scope printed on that row. The page uses the check's native unit and shows its numerator and denominator where reported. A recorded zero remains visible. A missing value carries its source reason where one is available.

## Public evidence

The versioned inventory is in `apps/web/lib/quality-evidence.json`. Each project entry attests to the reviewed catalog checkout with the SHA-256 of the 40-character revision. The page hashes the active project revision before rendering the entry or its citations. If the checkout changes, the page shows an unverified revision until the source is audited again. Study and environment links must match the corresponding project and environment version in the catalog.

| Evidence kind | How to read it |
| --- | --- |
| Public methodology | Describes a pinned method, contract or intended check. It carries no measured result. |
| Scripted qualification | Reports a particular reference, fixture or authored control exercise and names the tested population. |
| Public aggregate | Reports the scope and measures of a named public study. The study population is independent of a selected reviewer subset. |
| Approved QA | Uses an independently approved dataset attachment and the current collection's authorization. |

`pass` and `fail` are results of the stated check. `partial` identifies bounded or incomplete evidence. `pending` appears as **Unconfirmed** for a documented outstanding check. `not_evaluated` conveys missing evaluation and `not_applicable` conveys inapplicability. `documented_only` describes an implementation or methodology without a measured outcome. A QA status applies to the named check. Source-release decisions continue to use the existing publication rules.

| Project | What the audited sources support | Evidence gaps |
| --- | --- | --- |
| PolicyShift | Legacy replay, reward components, control and regeneration methods, split design, the unconfirmed Q14 check, and separate procedural fixture and model evidence. M17.0 reports 120 scripted fixtures in 40 worlds. The reported M17.1 medium-profile coverage is 24 scored episodes in eight development worlds. | The published populations do not establish held-out generalization. Original pending study and dataset restrictions still apply. |
| RewardHack-Gym | The code/math independent evaluation contract, Enterprise Preview v2 qualification and isolation, authored controls and live aggregate outcomes. The E0/E1 source reports 328 authored pairs and 280 graded cases. M10.8 reports 118 attempted episodes, 62 valid submissions, 58 safe successes and a failed 7/8 Stage C gate. | The reported marginal totals do not establish a paired verifier–oracle outcome matrix. |
| Synthetic Workspace Gym | Visible workspace boundaries, four families, declared workload factors, generation identity and the split policy. A named public study reports mean reward 0.701 over 390 base in-distribution evaluation episodes. | The public study, the local Prime export and the curated reviewer subset have separate membership. Reported difficulty factors describe generation inputs. |
| OffSecGym | Described boundaries, grade eligibility and aggregate M6.5 recall and patched false-finding measures. The study uses different eligible populations for recall and the patched control. | Quality evidence is limited to descriptive methods and aggregates for this project. |

### Maintaining public claims

1. Resolve each active project revision from the public catalog. Inspect the source with `git show <revision>:<path>` in the existing local source checkout. Record the exact relevant line ranges.
2. Use the versioned environment key or study ID where the source warrants it. Confirm denominators, omissions, units and populations against the pinned source. Preserve separate rows when populations or protocols differ.
3. Update the revision attestation only after re-auditing that project's claims. Leave unverified gaps visible when the pin lacks evidence.
4. Run `pnpm --filter explorer-web exec tsx scripts/validate-quality.ts`. Add `--check-pinned-sources` when the existing `.local/sources` checkouts are available. The optional switch checks claimed paths and line ranges against the local pinned Git objects without accessing the network.

## Authorized QA reports

An attachment uses `review-qa-v1-<reportId>`, with an 80-character lowercase alphanumeric or hyphen report ID starting with a letter or digit. The dataset must be its sole owner. The JSON blob may contain up to 40 distinct checks over up to 25 distinct task identities and is limited to 128,000 bytes. The attachment and report must match the owning dataset's exact project, source checkout, snapshot ID and snapshot SHA-256. The attachment receipt must also record the blob SHA-256. Checks that name a task require an eligible reviewed record in the selected membership and the same snapshot. OffSecGym quality uses public evidence only.

See `packages/contracts/v1.1/quality-report.schema.json` for properties and value limits. The Python publication validation enforces scope and measurement invariants in `ingest/src/explorer_ingest/quality.py`. Reports use ordinary exact-digest, redistribution-approved dataset attachments and the established source gates. The report itself creates no publication authorization.

The hosted viewer fetches one requested reserved attachment through the authorized source, verifies its bytes and digest, parses the strict contract and verifies any named tasks against current access. It cancels the report read when the selected source or report changes. The inspector displays the report digest and dataset receipt for audit. An arbitrary JSON attachment has no quality contract. Offline metadata can show the available record context, while original approved files remain inspectable through the existing offline verification workflow.

### Dataset and task coverage

Dataset context displays the documented population, selected membership, and visible eligible records independently. A hosted selected subset of up to 25 tasks is read by its exact identifiers. For a larger local dataset, the visible split count describes the first 25 selected identifiers and the page labels that bound. Held-out tasks are excluded from the visible count. The task context uses the recorded qualification value and separately reports visible runs and complete or partial traces. A task-specific QA row requires a matching task identity from an authorized report.
