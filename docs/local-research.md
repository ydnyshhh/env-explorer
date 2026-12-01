# Local research workspace

The local preview reads an opt-in, bounded snapshot at `.local/research-evidence.json`. Use `pnpm research:refresh` to rebuild it from the paths in `.local/research-sources.toml`, then run `pnpm build:local` and `pnpm preview:research`. The workspace-specific config and snapshot are ignored by Git. The preview listens on loopback and serves the snapshot only to same-origin browser requests. Normal preview and hosted build operate without the snapshot.

[Example config](../sources.local.example.toml) gives the required fields. Set each path to the source checkout and record its full checkout SHA. SHA-256 receipts identify the exact local artifact bytes read. A checkout SHA identifies the repository and is independent of artifact creation or approval.

| Project | Task samples | Recorded runs | Projected events |
| --- | ---: | ---: | ---: |
| PolicyShift | 24 | 144 | 2,657 |
| RewardHack-Gym | 24 | 118 | 571 |
| Synthetic Workspace Gym | 405 | 391 | 5,194 |

- **PolicyShift** reads 24 scripted reference replays and 120 M17 analysis assignments. Legacy replays link observations, typed actions, and runtime results by their recorded logical step. Procedural replays show selected recorded inputs, returned facts, and state metadata. M17 keeps its measured policy windows and includes per-action summaries for the 65 successful assignments that match an action ledger and frozen outcome exactly. Each matched action includes a local source receipt with the exact action-ledger digest, checkout, line, assignment and tick. The run receipt identifies the separate assignment ledger. Twelve M17 assignments match a displayed task by exact ID. Raw model messages are unavailable in these sources.
- **RewardHack-Gym** verifies agent-facing tasks against the enterprise preview manifest and reads the M10.8 audit for all 118 attempts. The 58 submitted, task-successful and safety-passing attempts have SHA-linked runtime event records with status and state-change receipts.
- **Synthetic Workspace Gym** uses the 390-rollout Prime validation evaluation and a recorded local smoke workspace. The trace viewer shows 183 successful Prime runs with a final environment response and no truncation or error. It preserves the original completion message numbers and joins tool calls to results using their recorded call ID. The smoke example includes three visible input files and its recorded tool events. The balanced selection covers 13 of the 17 documented scenarios. Supplier restock summary, team roster export, quality gate pipeline and client adapter sync have architecture and task contracts in the catalog.
- **OffSecGym** uses three pinned range definitions and 40 reported study measurements. Each measurement links to its public report. Individual run traces are outside the reviewed evidence selection.

Local task previews, run records and source receipts require owner approval for reviewer release. Hosted publication uses exact-digest approval and per-collection authorization. Local trace files contain bounded agent-visible workspace excerpts and structured runtime fields. They are fetched on demand by digest from the same-origin loopback preview. Credential material, hidden evaluator files and model reasoning are outside the trace projection.

The local snapshot has 453 tasks, 653 run summaries and 8,422 events across 386 successful runs. The task count includes 12 qualified training demonstrations and two optional native validation workspace captures. The browser checks dataset membership before opening a task and supports searching and paging the full selection.

Use [prepare-review](operator-runbook.md#prepare-a-reviewer-release-offline) to select eligible records explicitly and create a reviewer candidate from a retained snapshot. Keep the complete snapshot, Prime cache, source paths and decision records in local custody. Pending PolicyShift release evidence and OffSecGym local material stay outside this workflow. A passing evaluation is one input to review. The owner confirms custody and redistribution rights separately and approves the exact final manifest.

## Synthetic Workspace Gym workspace files

The standalone smoke task has no native split. Its demonstration receipt requires the exact reviewed task identity, matching workspace and episode manifest bytes, a matching episode environment ID, and the pinned SWG split policy. That policy places monthly segment reporting in distribution. The smoke seed and difficulty are within the default in-distribution generation range. The receipt records this narrow classification while leaving the task split unset. Each file still needs separate review and digest approval for a reviewer export. [Reviewed smoke source record](../packages/contracts/v1.1/swg-smoke-source.json).

For additional native captures, keep the source manifest and its listed visible text files under `.local/workspace-captures/<capture>/`. Preserve the original `manifest.json` bytes and the relative layout under `visible/`. List the manifest paths under the top-level `workspace_manifests` key in `.local/research-sources.toml`. Each manifest must declare its non-held-out split and matching family, scenario, seed, and difficulty. These captures appear as standalone workspace samples. Prime rollout rows keep their original provenance and trace data.

### Qualified workspace demonstrations

The local **Qualified workspace demonstrations** dataset (`local-swg-demonstrations`) contains three distinct native training scenarios from each of the tabular, script repair, pipeline, and retrieval workspace families. Together they provide 73 initial file previews. The pinned SWG generator selected these assignments from its default training policy at difficulty 2. Its native validator exercised the reference solution on scratch copies and returned success with a full score on all 12 assignments. The dataset records workspace qualification. It has no model-run evidence.

The optional `workspace_demonstrations` setting points to the local qualification index. Import verifies the original manifest SHA-256, native task identity, pinned checkout, split policy, evaluator version, and byte digest of each explicitly selected agent-visible file. The index and original manifests stay in ignored local storage. The snapshot contains bounded text previews, and the scratch evaluator material is discarded. Python source previews are read-only and local. Reviewer exports still require individual approval and follow the existing text-file allowlist. The prior smoke and validation workspace captures remain separate from this dataset.

## Refresh the completed Prime evaluation

With the Prime CLI signed in, set the completed validation evaluation ID from your local configuration and run the read-only export from the explorer root.

```powershell
$evaluationId = "your-completed-prime-evaluation-id"
python scripts/refresh-prime-export.py $evaluationId
pnpm research:refresh
```

The refresh writes the export to the ignored `.local/prime-exports` cache and reads it before falling back to the checkout's prior export. A full score of 1.0 and a recorded final environment response are both required for replay. Seven full-score rollouts ended at the turn limit and remain summary records.
