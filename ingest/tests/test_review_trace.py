"""Synthetic report-formatting traces for browser and publication tests."""

from hashlib import sha256
from pathlib import Path

import pytest

from explorer_ingest.trace_details import parse_trace
from explorer_ingest.remote import request_rows
from explorer_ingest.validation import canonical, strict_json, validate
from test_prepare_review import AUTHORIZED, COLLECTION, PROJECT, fixture, prepare, selection_row

RUN_ID = "toy-run-1"
TRACE_ID = "toy-run-1-trace"


def trace_fixture(directory):
    snapshot, selection = fixture(directory)
    events = [
        dict(sequence=index * 3, category="Runtime", summary=f"Checked formatting item {index + 1}.",
             elapsed=index / 4, timestamp=None, outcome=None, fields=[], excerpts=[])
        for index in range(60)
    ]
    events[24].update(
        category="Tool call", summary="Inspect the report headings.",
        fields=[dict(label="Tool name", value="list_report_headings")],
        excerpts=[dict(label="Tool arguments", text='{"document":"toy-report"}', truncated=False)],
    )
    events[26].update(
        category="Tool result", summary="Read the report headings.",
        requestSequence=events[24]["sequence"], outcome="Success",
        excerpts=[dict(label="Tool result", text="Heading A, Heading B", truncated=False)],
    )
    bundle = dict(schemaVersion="1.0", projectionVersion="review-trace/1.0", project=PROJECT,
                  run=RUN_ID, completeness="partial", events=events)
    selection["attachments"].append(dict(
        project=PROJECT, id=TRACE_ID, ownerKind="run", ownerId=RUN_ID,
        classification="approved_reviewer", authorization=AUTHORIZED, artifactId="toy-trace",
        format="json", title="Toy formatting trace", file=dict(path="toy-trace.json")))
    return snapshot, selection, bundle


def write_trace(directory, selection, bundle):
    raw = canonical(bundle)
    (directory / "toy-trace.json").write_bytes(raw)
    selection["attachments"][-1]["file"].update(bytes=len(raw), sha256=sha256(raw).hexdigest())
    return raw


def write_local_metadata(directory, records, bundle):
    # Local transport keeps the legacy loopback envelope. The hosted transport
    # normalizes the same approved data to this rendering contract on read.
    local_events = []
    for event in bundle["events"]:
        fields = event["fields"].copy()
        if "requestSequence" in event:
            fields.append(dict(label="Request message", value=str(event["requestSequence"])))
        local_events.append(dict(sequence=event["sequence"], fields=fields, excerpts=event["excerpts"]))
    local = canonical(dict(project=PROJECT, run=RUN_ID, events=local_events))
    (directory / "local-trace.json").write_bytes(local)
    snapshot = dict(
        schemaVersion="1.0", collection="local-research", origins={},
        traceBundles={f"{PROJECT}/{RUN_ID}": sha256(local).hexdigest()},
        records=[dict(kind=row.kind, body=row.body) for row in records if row.kind in {"task","study","dataset","run","event"}],
    )
    (directory / "local-evidence.json").write_bytes(canonical(snapshot))


def test_summary_only_run_cannot_receive_a_trace_even_with_a_separate_include(tmp_path):
    snapshot, selection, bundle = trace_fixture(tmp_path)
    selection_row(selection, RUN_ID)["summaryOnly"] = True
    write_trace(tmp_path, selection, bundle)
    with pytest.raises(ValueError, match="summary-only run cannot have"):
        prepare(tmp_path, snapshot, selection)
    assert not (tmp_path / "review").exists()


def test_release_records_and_approved_trace_are_bound(tmp_path):
    snapshot, selection, bundle = trace_fixture(tmp_path)
    raw = write_trace(tmp_path, selection, bundle)
    dry_run = prepare(tmp_path, snapshot, selection, dry_run=True)
    assert not (tmp_path / "review").exists()
    report = prepare(tmp_path, snapshot, selection)
    assert dry_run["manifestSha256"] == report["manifestSha256"]
    _, records, _ = validate(tmp_path / "review")
    events = [r.body for r in records if r.kind == "event"]
    run = next(r.body for r in records if r.kind == "run" and r.body["id"] == RUN_ID)
    attachment = next(r.body for r in records if r.kind == "artifact" and r.body["id"] == TRACE_ID)
    assert report["exportedByKind"]["event"] == len(events) == 60
    assert sorted(item["sequence"] for item in events) == [i * 3 for i in range(60)]
    assert run["traceDetail"]["sha256"] == attachment["sha256"] == sha256(raw).hexdigest()
    assert run["traceDetail"]["firstSequence"] == 0 and run["traceDetail"]["lastSequence"] == 177
    assert run["completeness"] == "partial"
    assert attachment["traceRun"] == RUN_ID
    assert run["traceDetail"]["artifactId"] == attachment["id"]
    assert all("excerpts" not in item and item["lineage"] == attachment["lineage"] for item in events)
    assert (tmp_path / "review" / "blobs" / f"{attachment['sha256']}.json").read_bytes() == raw


@pytest.mark.parametrize(("change", "error"), [
    ("wrong_run", "different run"),
    ("early_result", "unavailable tool call"),
    ("same_sequence", "unique and ordered"),
    ("unknown_field", "Invalid reviewer trace detail bundle"),
    ("too_many", "Invalid reviewer trace detail bundle"),
    ("offsec", "Invalid reviewer trace detail bundle"),
])
def test_trace_rejects_ineligible_payloads(tmp_path, change, error):
    _, _, bundle = trace_fixture(tmp_path)
    if change == "wrong_run":
        bundle["run"] = "different-run"
    elif change == "early_result":
        bundle["events"][26]["requestSequence"] = 90
    elif change == "same_sequence":
        bundle["events"][26]["sequence"] = bundle["events"][25]["sequence"]
    elif change == "unknown_field":
        bundle["events"][0]["extra"] = "Never copied"
    elif change == "too_many":
        bundle["events"] *= 9
    elif change == "offsec":
        bundle["project"] = "offsec-gym"
    with pytest.raises(ValueError, match=error):
        parse_trace(canonical(bundle), PROJECT, RUN_ID)


def test_withheld_trace_remains_summary_only(tmp_path):
    snapshot, selection, bundle = trace_fixture(tmp_path)
    write_trace(tmp_path, selection, bundle)
    selection["attachments"][-1]["authorization"] = {**AUTHORIZED, "redistribution": "pending"}
    report = prepare(tmp_path, snapshot, selection)
    assert "event" not in report["exportedByKind"]
    assert report["attachmentBlockedByReason"]["redistributionPending"] == 1
    _, records, _ = validate(tmp_path / "review")
    run = next(r.body for r in records if r.kind == "run" and r.body["id"] == RUN_ID)
    assert "traceDetail" not in run
    assert run["completeness"] == "unavailable"


if __name__ == "__main__":
    from argparse import ArgumentParser
    from test_prepare_review import inputs
    from explorer_ingest.review import prepare_review

    parser = ArgumentParser(description="Create synthetic R2 trace and release fixtures.")
    parser.add_argument("folder", type=Path)
    parser.add_argument("--collection", default=COLLECTION)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    snapshot, selection, bundle = trace_fixture(args.folder)
    selection["collection"] = args.collection
    write_trace(args.folder, selection, bundle)
    snapshot_path, selection_path = inputs(args.folder, snapshot, selection)
    report = prepare_review(snapshot_path, selection_path, args.collection, args.folder / "review",
                            attachments_root=args.folder)
    manifest, records, digest = validate(args.folder / "review")
    write_local_metadata(args.folder, records, bundle)
    rpc = dict(collection_slug=args.collection,manifest_digest=digest,manifest_body=manifest.model_dump(),
               payload=request_rows(manifest, records))
    (args.folder / "hosted-rpc.json").write_bytes(canonical(rpc))
    (args.folder / "preparation-report.json").write_bytes(canonical(report))
    print(canonical(report).decode(), end="")
