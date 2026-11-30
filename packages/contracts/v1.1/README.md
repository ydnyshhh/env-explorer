# Reviewer release contract 1.1

A release manifest uses schema version 1.1 and adapter version 1.1.0. It binds exact record and blob files, public documentation revisions, the snapshot ID and exact snapshot SHA-256, the normalized selection SHA-256, and any explicitly named corrections.

The [lineage schema](lineage.schema.json) extends the [v1 record schema](../v1/record.schema.json) on reviewer tasks, runs, datasets, studies, artifacts and trace events. The 1.1 validator requires lineage on those bodies and keeps public records on legacy identities. Earlier manifests continue to use the v1 contract. Viewer URLs retain the existing collection and record keys. The stored UUID for a reviewer record also includes the snapshot ID. Run-owned details use the versioned [trace manifest](trace-manifest.schema.json) and [trace bundle](trace-bundle.schema.json).

- The recorded source checkout comes from the local capture. The manifest’s revisions map pins the public citations.
- The snapshot ID and SHA-256 identify one immutable local snapshot within a collection.
- The artifact ID is a logical name. Its SHA-256 comes from the local origin receipt or the verified attachment bytes. Owners retain and verify the original evidence separately.
- The protocol identifies the generation or evaluation procedure. The projection version identifies the normalization contract. These receipt fields establish provenance for a prepared record. Custody, redistribution and approval have their own checks.

The [selection schema](selection.schema.json) and [manifest schema](manifest.schema.json) describe the authoring and output formats. Runtime validation adds field allowlists, typed dependencies and digest checks. Generate a synthetic example using the [operator runbook](../../../docs/operator-runbook.md).

Regenerate the lineage schema with `pnpm --filter explorer-web exec tsx scripts/contracts.ts`. Regenerate the CLI schemas from the repository root with `python -m explorer_ingest.review_schemas` in the ingest environment.
