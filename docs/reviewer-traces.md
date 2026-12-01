# Reviewer trace details

The first reviewer release uses a maximum of 25 explicitly selected members per dataset. The viewer shows documented population, approved membership and visible rows separately. Local full membership is available through the loopback research preview. An empty selection or a revoked member leaves the corresponding row unavailable in the viewer.

## Prepare a trace

1. For a trace, select an eligible successful run and any required study and task in `prepare-review`. Keep its full local capture in owner custody. An explicitly approved `summaryOnly` run can retain its outcome and metrics without a trace, including when it failed, truncated, or received no grade.
2. Author a separate [trace bundle](../packages/contracts/v1.1/trace-bundle.schema.json) from reviewed excerpts. List its project and run, keep original sequence numbers in order, and label coverage as partial or complete for the projected sequence. The 1.0 contract caps the input at 2 MB and 500 events.
3. Select that file as a JSON attachment with `ownerKind` set to `run`. Supply its exact size and digest and a separate authorization reference. Review every requested field and excerpt.
4. Validate the output and follow the [local approval workflow](operator-runbook.md#prepare-a-reviewer-release-offline). No trace bytes are prepared when the attachment is withheld. The run remains summary-only.

The generated [run manifest](../packages/contracts/v1.1/trace-manifest.schema.json) binds the artifact ID, digest, bytes, projected coverage and event range. Event summaries are derived from the exact approved JSON. The sequence can have gaps. A recorded tool result can link back to an included earlier tool call. Matched request and result excerpts use bounded agent-visible or runtime text.

The hosted adapter looks up the authorized artifact within the current collection, verifies its run and snapshot ownership, and only then requests Storage. It verifies the downloaded bytes and the bundle’s run and sequence range before rendering. Local traces and authorized hosted traces use the same inspector. On transport failure, summaries remain visible and the inspector offers a detail retry. Navigation and sign-out discard the active request and any previously loaded details. OffSecGym continues to use its documented aggregate and descriptive evidence.

The review trace contract is additive to the 1.1 release manifest. Correcting a trace can require new receipts for the run, the artifact, and the affected event sequence IDs. If needed, name earlier exact event UUIDs in the attachment’s `previousEventRecordIds` map. Storage scope includes the run ID, and migration `20261201000300_review_trace_details.sql` requires a live run owner for users to read its private artifact.

## Synthetic verification

Generate the 60-event formatting fixture and dry-run candidate in a fresh ignored folder. The generator also builds the loopback fixture and the synthetic disposable hosted RPC request.

~~~powershell
uv run --project ingest python ingest/tests/test_review_trace.py .local/qa/reviewer-trace-fixture --collection arim-labs
~~~

Set `EXPLORER_TEST_TRACE_FIXTURE` to the generated fixture directory when running the browser suite. Local tests intercept the loopback evidence endpoint. Hosted tests require the disposable local Supabase credentials documented in [Deployment](deployment.md). The [rollback-only SQL verifier](../supabase/tests/review_trace_sql.py) uses the same generator with its default `review-fixtures` collection and checks ownership, anonymity, cross-collection denial and revocation.
