# Operator runbook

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
