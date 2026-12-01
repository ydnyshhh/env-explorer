# Operator runbook

## Prepare a reviewer release offline

Use an explicit [selection manifest](../packages/contracts/v1.1/selection.schema.json). Enter the exact SHA-256 of the local snapshot and choose a stable logical snapshot ID. Each selected identity names the project, kind and ID. List the approved fields and attest evidence review, custody and redistribution independently. Keep the underlying authorization and provenance files in owner custody. Use a logical decision reference, artifact ID and protocol.

Generate a ready-to-review selection template from synthetic fixtures in a fresh ignored directory from the repository root with the ingest development environment.

~~~powershell
uv run --project ingest python ingest/tests/test_prepare_review.py .local/qa/review-example
uv run --project ingest explorer-ingest prepare-review --snapshot .local/qa/review-example/snapshot.json --selection .local/qa/review-example/selection.json --collection review-fixtures --attachments-root .local/qa/review-example --out .local/qa/review-example/export --dry-run
~~~

Examine the input, selected, blocked, dependency and export counts in the JSON report. Remove `--dry-run` to write the candidate files with the same digest. An identical export can be prepared again at the same destination. Keep the report, selection, manifest and authorization evidence together locally. Preparation creates no approval receipt. A selection with zero eligible rows produces a report and no manifest.

Only selected fields are copied. Required identity and dependency fields must be present. List the approved subset of up to 25 IDs for each selected dataset, including an empty list when no members are authorized. A referenced task or local study needs a separate authorized entry.

Set `summaryOnly: true` on an authorized run to release selected native metadata and metrics independently of trajectory availability. This includes failed, truncated and ungraded attempts. The manifest carries no event or trace attachment for that run. The pending PolicyShift release gates also apply to summary-only selections. Report failure rates with the source study denominators and describe which outcomes the curated summary selection covers.

To approve inline files for a selected Synthetic Workspace Gym task, add a `workspacePreviews` entry for each file. Supply its exact relative path, SHA-256 of the UTF-8 preview text stored in the snapshot, `visibility: "agent_visible_non_heldout"`, and a separate authorization decision. The task needs a source-recorded non-held-out split or the importer’s verified standalone demonstration receipt. The smoke demonstration retains a null split. A different unclassified workspace still needs native split metadata. Review the actual text for hidden evaluator content and reference answers before approval. Preparation checks the digest, confines the path, rejects private path classes, and limits output to bounded text previews already present in the selected snapshot.

Downloadable attachments require their own owner decision, a selected record, a relative path under `--attachments-root`, and an exact byte length and SHA-256. Use plain text, CSV, JSON or JSONL for task and dataset attachments. Use the [trace contract](reviewer-traces.md) for a separately approved run-owned JSON bundle.

Use `validate` and `plan` to inspect the candidate, pass the exact digest to `approve`, then repeat `publish --dry-run` against the same export with its collection. Use `verify` against that digest only after a separately authorized commit. Offline checks make no remote requests.

### Correct an existing reviewer record

Prepare a new snapshot with the corrected bytes. Run `plan --show-record-ids` on the prior verified export and set `previousRecordId` to the corresponding active record UUID. The public revision and visible identity must match. Select replacements for active dependents that would otherwise retain outdated links and for attachments that would otherwise lose their only owner. The transaction records the old and new UUIDs and retires the exact listed rows. Earlier batches and source receipts remain available to owners for audit. An extended selection against identical snapshot bytes can add distinct approved records. To change an existing immutable record, use a new snapshot and an explicit correction.

## Inspect and import

1. Copy `sources.example.toml` to the ignored `sources.toml`. Point each entry to a read-only checkout. Confirm the revision and that unpublished files remain in separate custody.
2. Run the inventory. Extract one reviewed project revision into a new folder. Use `--projection` only for owner-reviewed JSONL that conforms to the shared contract. Use `--blobs` to point at approved content-addressed files and keep the original approval records offline.
3. Validate and plan. Inspect every record, source link, object and sensitive-field omission. Supply current existing DB and storage bytes from the Supabase console for a conservative ceiling check. The offline plan does not query remote conflicts or quota usage.
4. Approve the exact manifest digest only after review. Run the dry-run once more. Keep a copy of `manifest.json`, `records.jsonl`, `approval.json` and blobs in local owner custody.
5. Run the live command only with the locally configured administrative key and explicit authorization. Verify remote records and complete object hashes against the export.

```bash
uv run --project ingest explorer-ingest inventory --out .local/inventory
uv run --project ingest explorer-ingest extract --project policy-shift --source .local/sources/policy-shift --out .local/exports/policy-shift
uv run --project ingest explorer-ingest validate --export .local/exports/policy-shift
uv run --project ingest explorer-ingest plan --export .local/exports/policy-shift --db-used DB_BYTES --storage-used STORAGE_BYTES
uv run --project ingest explorer-ingest approve --export .local/exports/policy-shift --manifest-sha256 REVIEWED_SHA256
uv run --project ingest explorer-ingest publish --export .local/exports/policy-shift --dry-run
uv run --project ingest explorer-ingest publish --export .local/exports/policy-shift --confirm-manifest REVIEWED_SHA256 --db-used DB_BYTES --storage-used STORAGE_BYTES
uv run --project ingest explorer-ingest verify --export .local/exports/policy-shift --batch REVIEWED_SHA256
uv run --project ingest explorer-ingest export-offline --export .local/exports/policy-shift --out .local/offline-approved
```

Artifacts use `approved/<collection>/<SHA256(project/revision)>/<file SHA256>.<format>`. Public source metadata is manually curated per verified Git revision. To add a version, update the reviewed public metadata and inventory against the new checkout. For a complete replacement snapshot, pass `extract --supersede-revision PREVIOUS_SOURCE_SHA` and include the new revision's approved project records and dependencies. Review both the retirement scope and replacement records before approval. The transaction archives the old revision and publishes the new one together. Conflicting content within one source revision is rejected. Republishing identical checked bytes and records is idempotent.

An interrupted publication writes `failure.json` to the local export. Retry the same exact digest. An approved object staged before an unconfirmed commit remains private. Before deleting an orphan via the Storage API, confirm no committed artifact record references its exact bucket/path and pause other publishers. Preserve the object when the commit status is uncertain.

## Membership and revocation

Verify the user's exact UUID in the Supabase Auth console. Run a dry-run first and run the equivalent `--confirm` command only after authorization. Supply an optional UTC ISO 8601 expiry with `grant --expires`.

```bash
uv run --project ingest explorer-ingest grant --user REVIEWER_UUID --dry-run
uv run --project ingest explorer-ingest revoke --user REVIEWER_UUID --dry-run
uv run --project ingest explorer-ingest revoke-record --record RECORD_UUID --dry-run
```

Record revocation preserves the underlying audit evidence and removes applicable child access. Reviewers never need Supabase project dashboard access. New reads and new signed URL requests stop after revocation. Previously issued signed URLs expire at their original deadline. Keep signed links short-lived if operating a separate client that issues them.

## Maintenance and troubleshooting

- Use the provider console to check storage, database usage and cached/uncached egress. Stop new publication and review costs close to the configured ceilings. Restore a paused free project from its console before an expected review.
- Back up approved exports separately from the web output. Maintain an owner-controlled database schema and role backup plus private Storage objects as permitted. To recover, apply migrations to an authorized replacement project and restore known approved batches and audited membership records.
- For OAuth callback errors, compare the exact origin and callback path in Supabase and the provider, then restart sign-in in the same browser. Verify the deployment contains public configuration only. For download errors, check authorization first, then stored MIME type, size and hash.
- Stop the dev preview with Ctrl+C. Stop only the local `environment-explorer-local` Supabase stack with its CLI. Local tooling folders, output folders and the Python virtual environment may be removed after saving any owner-approved exports. Leave the four source repositories and remote collections untouched.

## Update capability evidence and task anatomy

When reviewing capability claims for a new source revision, inspect the exact pinned files and update the [capability evidence inventory](capability-evidence.md) alongside its validated manifest. Recheck the claim's scope against the current environment registry. Rebuild both static modes and run their existing audits. A source revision change leaves earlier claims unverified until that audit is renewed.

Task anatomy reads existing task, environment, run and event projections. To show initial files, select individually approved visible workspace previews through `prepare-review`. To show a summary-only attempt, approve its run summary separately from any trace. The task, project, environment version and linked run must match exactly. Use the existing release gates for pending PolicyShift records and the descriptive OffSecGym boundary.

Review revised source evidence with the pinned-source validators in the quality and reproduction guides. For a new sample kit, prepare an explicit basis candidate, confirm each file and digest, and include approved requests in a new final candidate. The ordinary exact-digest batch approval follows the final closure check. [Quality evidence](quality-evidence.md) · [Reproduction guides](reproduction-guides.md) · [Owner kit steps](reviewer-kits.md#prepare-and-review-a-kit-offline)
