# Reviewer evidence kits

A kit packages a bounded selection from an authorized dataset. The index is a separately approved, dataset-owned JSON attachment named `review-kit-v1-<kitId>`. Its contents remain existing individual JSON, JSONL, CSV or text attachments. A Markdown filename uses the ordinary text attachment format. PolicyShift source-release restrictions still apply. OffSecGym stays within its descriptive and aggregate scope.

The index binds the dataset source checkout and snapshot receipt, the exact task and run scope, the required study dependencies, and every member's expected owner, size and SHA-256. Candidate validation compares record body digests before publication. The dataset body digest excludes its artifact list to accommodate attaching this kit in the second pass. All other selected body digests use the exact canonical projection. The ZIP is assembled locally from verified content. [Index schema](../packages/contracts/v1.1/reviewer-kit.schema.json)

The version 1.0 derivations and canonical byte rules are part of its validation contract. Preserve those rules for existing kits when adding a new format version.

## Prepare and review a kit offline

1. Run `prepare-review` on an explicit eligible selection to create a fresh first-pass candidate. Select the dataset members, run summaries and individually approved previews relevant to the intended kit. Include existing attachments only when their owners and intended use already have documented approval intent. [Review preparation](operator-runbook.md#prepare-a-reviewer-release-offline)
2. Author a kit selection against that candidate's exact SHA-256. Supply `taskIds`, `runIds`, `artifacts`, `derive`, and `workspaceFiles` explicitly. Empty arrays select no members from that category. `artifacts` identifies exact already selected attachments by ID, declared owner and desired archive path. `derive` can include `readme`, `dataset_card`, `task_samples`, or `run_summaries`. `workspaceFiles` pairs a selected SWG task ID with one exact visible input path. The input must have all its bytes in the approved projection and a qualifying split or the existing validated standalone demonstration receipt. A requested unavailable member aborts preparation. [Selection schema](../packages/contracts/v1.1/reviewer-kit-selection.schema.json)
3. Run `prepare-kit` in dry-run mode and inspect the declared bytes, exact member digest list and the authorized artifacts omitted within the selected scope. The owner-only omission list covers artifacts present in the basis candidate. Rerun without `--dry-run` into a fresh ignored directory. A preview and a materialized candidate derive identical member bytes. The helper creates no authorization receipt and makes no remote requests.

```bash
uv run --project ingest --locked --python 3.12 explorer-ingest prepare-kit \
  --candidate .local/review-exports/reviewer-candidate \
  --selection .local/kit-selections/reviewer-kit.json \
  --out .local/kit-candidates/reviewer-kit --dry-run
```

4. Review every generated blob and its digest. The helper returns `attachmentRequests` with the exact inputs for the existing selection. These deliberately omit the `authorization` block. Add separately documented redistribution and custody decisions to the ordinary owner selection. Keep the generated filenames readable from the owner-chosen `--attachments-root` and update the relative request paths as needed. Reuse previously selected attachments without duplicating their records.
5. Rerun `prepare-review` into a fresh final candidate. Any missing member, wrong owner, withheld generated artifact, changed source record or mismatched byte digest aborts the final validation. The git-backed source checkout identifies the source, and the kit's snapshot hash identifies the reviewed input. Evaluate quotas and approve the exact final release digest separately through the existing workflow. [Approval and readback](operator-runbook.md)

A selected run must link to an eligible selected task and the exact authorized study. Summary output omits the trace attachment pointer. A trajectory requires a separately selected authorized run-owned trace attachment and the existing trace byte and event limits. Derived task JSONL omits preview bytes and attachment lists. Use explicit `workspaceFiles` for any desired full visible file. A prepared kit is evidence for inspection. [Reproduction guides](reproduction-guides.md)

## Pack and verify

The owner can pack the **final** validated candidate even before final publication approval. The reviewer can use the same verifier on a downloaded ZIP or on an already extracted directory. The verifier reads the ZIP in place using standard Python. It validates archive names, types, declared sizes, and member identity before reading contents. It rejects unsupported compression types, path aliasing, symlinks, unexpected files, and changed digests. It does not extract or execute archive contents.

```bash
uv run --project ingest --locked --python 3.12 explorer-ingest pack-kit \
  --export .local/review-exports/reviewer-final --project synthetic-workspace-gym \
  --kit chosen-id --out .local/kit-candidates/reviewer-kit.zip

uv run --project ingest --locked --python 3.12 explorer-ingest verify-kit \
  --file .local/kit-candidates/reviewer-kit.zip --manifest-sha256 <authenticated-index-sha256>
```

Treat the ZIP as the package root. `manifest.json` contains the exact verified dataset-owned index bytes. `checksums.sha256` uses ASCII-sorted `digest` plus two spaces plus relative path, one LF-terminated line per manifest or content file. There is no checksum entry for the checksum file itself. Owner packaging uses sorted entries and a fixed legal ZIP timestamp. Browser and owner archives can differ in container bytes while preserving identical uncompressed members.

The optional expected digest comes from the authenticated dashboard or a separately confirmed owner receipt. Without it, the checks establish internal byte consistency. To verify an individual file without installing the CLI, use `Get-FileHash -Algorithm SHA256 -LiteralPath .\file` on PowerShell or `shasum -a 256 ./file` on POSIX and compare with the authenticated listing. Verify the manifest digest separately for a saved kit.

## Bounds and evidence custody

- 40 content files, 10,000,000 bytes of uncompressed content and a 256,000-byte index maximum. A selected trace retains its 2,000,000-byte and 500-event limits. At most 25 tasks and 100 exact linked runs can be named by a kit.
- A full kit uses up to 41 Storage fetches for one index and 40 members, plus authorized record lookups. On-demand packing can hold the checked files and the resulting ZIP concurrently. Plan for roughly 20 MB of combined input/output bytes, with additional temporary copies, browser overhead, and metadata. These are bounds and estimates, independent of provider quotas. Observe actual authenticated traffic and review quotas before any real release.
- Package selection, verification and download create no new access grants. The authenticated Storage request governs each member. Successful downloads are held by the reviewer, including after collection access changes. [Access model](access-model.md)

## Run the synthetic fixture

```bash
uv run --project ingest --locked --python 3.12 python ingest/tests/test_reviewer_kits.py \
  .local/qa/reviewer-kit-fixture --collection arim-labs
```

The fixture runs both review passes and writes a browser-compatible final candidate, synthetic QA record, `kit.zip`, and `kit-receipt.json`. The archive contains seven content files, including two visible text files, the selected task and run projections, and the separate QA attachment. One additional workspace file stays withheld. The final release approval remains the ordinary separate CLI operation.
