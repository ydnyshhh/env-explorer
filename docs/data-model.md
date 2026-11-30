# Data model

Each public or reviewer-approved projection carries a project slug, pinned source reference and exact source key. Environments use a composite route key containing project, version and source ID. UUIDv5 identity includes collection, source revision, kind and exact source key. Artifact bytes use SHA-256. Study and dataset IDs are project-scoped. Event sequence is unique within a run.

The v1 SQL implementation consolidates approved projection types in `research_records`. The row's kind, project, identity, release classification, collection and batch are SQL attributes. Kind-specific fields are strict Zod and JSON Schema projections. Pydantic validates local record and manifest envelopes. SQL generated columns and indexes support common filters. Task pagination reads compact summaries while task details request the full reviewed projection. Source reviewer packs, evaluator state and unpublished evidence remain in source custody.

`explorer_private.record_links` enforces same-collection foreign keys. The service publication routine checks typed project and record references before committing. A task may reference an environment and approved files. A run references a study and optionally a task. An event references a run. Artifact records require an owning task or dataset in the approved batch. Metrics embed exact unit, numerator, eligible denominator or population size and optional missing reason. Nulls remain null.

`explorer_private.batches` and `batch_items` record import receipts. The original row remains immutable when an identical projection appears in a subsequent batch. Conflicts require an explicit correction plan, as documented in the operator runbook. Reviewer membership and owner audit receipts live in the private schema.

The exports use a versioned manifest, canonical UTF-8 JSONL and optional content-addressed blobs. Source revision and SHA-256 bind the exact file bytes. The current relational design intentionally consolidates experiment conditions and metric observations and has no separate training qualification table. It exposes QA labels independently of approval.
