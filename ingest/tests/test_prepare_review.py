from copy import deepcopy
from hashlib import sha256
from pathlib import Path

import pytest

from explorer_ingest import cli
from explorer_ingest.adapters import record_id
from explorer_ingest.review import FIELDS, prepare_review, public_rows
from explorer_ingest.validation import canonical, strict_json, validate

PROJECT = "synthetic-workspace-gym"
COLLECTION = "review-fixtures"
CHECKOUT = "a" * 40
SOURCE_DIGEST = "b" * 64
AUTHORIZED = dict(decision="include", evidenceReview="cleared", custody="confirmed",
                  redistribution="allowed", reference="synthetic-test-attestation")


def fixture(tmp_path):
    public = public_rows()
    environment = next(key for kind, project, key in public if kind == "environment" and project == PROJECT)
    rows = []
    entries = []
    origins = {}

    def record(kind, identifier, **fields):
        rows.append(dict(kind=kind, body=dict(project=PROJECT, id=identifier, **fields)))
        origins[f"{kind}/{PROJECT}/{identifier}"] = dict(
            path="local-capture/synthetic.jsonl", sha256=SOURCE_DIGEST, checkout=CHECKOUT, line=len(rows),
        )
        entries.append(dict(kind=kind, project=PROJECT, id=identifier, classification="approved_reviewer",
                            authorization=deepcopy(AUTHORIZED), fields=sorted(FIELDS[kind] & fields.keys()),
                            receipt=dict(artifactId="synthetic-source", artifactSha256=SOURCE_DIGEST,
                                         sourceCheckout=CHECKOUT, protocol="toy-report-v1")))

    record("study", "toy-study", title="Toy study", summary="A synthetic exercise in formatting.",
           protocol="Use the example inputs.", limits="Synthetic only.", model=None, date=None, metrics=[],
           evidence="Local evidence")
    for i in (1, 2, 3, 4):
        record("task", f"toy-task-{i}", title=f"Toy Task {i}", environment=environment, family="document",
               version="toy-v1", seed=i, difficulty=None, split="showcase", variant=None,
               qa="pending" if i == 3 else "pass", prompt="Format the toy report.", observation="Blank report.",
               evaluation="Check headings.", restrictedField="NEVER-EXPORT-THIS",
               source=dict(path="local-only/research.jsonl", start=1), artifactIds=["never-copy"])
        if i <= 2:
            record("run", f"toy-run-{i}", title=f"Toy Run {i}", study="toy-study", task=f"toy-task-{i}",
                   status="completed", sourceStatus="completed", termination="has_final_env_response",
                   validGrade=True, completeness="complete", metrics=[])
    entries.pop()  # The fourth task is unrelated to the selection.
    record("dataset", "toy-dataset", title="Toy dataset", population="Four synthetic tasks.",
           qualification="Formatting exercises", taskIds=["toy-task-4"])
    entries[-1]["members"] = ["toy-task-2", "toy-task-1"]
    rows.append(dict(kind="event", body=dict(project=PROJECT, id="toy-event", run="toy-run-1")))
    attachment = b"Toy report\n"
    (tmp_path / "toy.txt").write_bytes(attachment)
    attachments = [
        dict(project=PROJECT, id="toy-attachment", ownerKind="task", ownerId="toy-task-1",
             classification="approved_reviewer", authorization=deepcopy(AUTHORIZED), format="txt",
             title="Toy file", artifactId="toy-text", file=dict(path="toy.txt", bytes=len(attachment),
                                                                sha256=sha256(attachment).hexdigest())),
        dict(project=PROJECT, id="withheld-file", ownerKind="task", ownerId="toy-task-1",
             classification="approved_reviewer", authorization={**AUTHORIZED, "decision": "withhold"},
             format="txt", title="Withheld", artifactId="private-text",
             file=dict(path="not-read.txt", bytes=1, sha256="c" * 64)),
    ]
    snapshot = dict(schemaVersion="1.0", collection="local-research", records=rows, origins=origins,
                    traceBundles={f"{PROJECT}/toy-run-1": "d" * 64},
                    datasetMembers={f"{PROJECT}/toy-dataset": [f"toy-task-{n}" for n in (1, 2, 3, 4)]})
    selection = dict(schemaVersion="1.0", collection=COLLECTION, snapshotId="toy-snapshot-a",
                     records=entries, attachments=attachments)
    select_preview(snapshot, selection)
    return snapshot, selection


def inputs(tmp_path, snapshot, selection):
    raw = canonical(snapshot)
    snapshot_path = tmp_path / "snapshot.json"
    selection_path = tmp_path / "selection.json"
    snapshot_path.write_bytes(raw)
    selection_path.write_bytes(canonical({**selection, "snapshotSha256": sha256(raw).hexdigest()}))
    return snapshot_path, selection_path


def prepare(tmp_path, snapshot, selection, name="review", **kwargs):
    snapshot_path, selection_path = inputs(tmp_path, snapshot, selection)
    return prepare_review(snapshot_path, selection_path, COLLECTION, tmp_path / name,
                          attachments_root=tmp_path, **kwargs)


def local_row(snapshot, identifier):
    return next(row["body"] for row in snapshot["records"] if row["body"]["id"] == identifier)


def selection_row(selection, identifier):
    return next(row for row in selection["records"] if row["id"] == identifier)


def test_projection_is_offline_reproducible_and_approval_is_explicit(tmp_path, monkeypatch, capsys):
    def unexpected_remote():
        pytest.fail("Preparation requested a remote connection")

    monkeypatch.setattr(cli, "Remote", unexpected_remote)
    snapshot, selection = fixture(tmp_path)
    source, options = inputs(tmp_path, snapshot, selection)
    output = tmp_path / "review"
    arguments = ["prepare-review", "--snapshot", str(source), "--selection", str(options),
                 "--out", str(output), "--collection", COLLECTION, "--attachments-root", str(tmp_path)]
    assert cli.main([*arguments, "--dry-run"]) == 0
    dry_run = strict_json(capsys.readouterr().out)
    assert not output.exists()
    assert dry_run["inputByKind"] == {"task": 4, "run": 2, "dataset": 1, "event": 1, "study": 1}
    assert dry_run["selectedByKind"]["task"] == 3
    assert dry_run["blockedByReason"] == {"sourceQaPending": 1}
    assert dry_run["unselectedByKind"] == {"event": 1, "task": 1}
    assert dry_run["attachmentBlockedByReason"] == {"withheld": 1}
    assert dry_run["attachmentCandidateCount"] == 1
    assert dry_run["publicDependenciesByKind"] == {"project": 1, "environment": 1}
    assert dry_run["exportedByKind"] == {
        "task": 2, "run": 2, "dataset": 1, "study": 1, "project": 1, "environment": 1, "artifact": 1,
    }
    assert cli.main(arguments) == 0
    prepared = strict_json(capsys.readouterr().out)
    manifest, records, digest = validate(output)
    assert prepared["manifestSha256"] == dry_run["manifestSha256"] == digest
    assert manifest.revisions[PROJECT] != CHECKOUT
    assert manifest.reviewRelease.snapshotId == "toy-snapshot-a"
    raw_records = (output / "records.jsonl").read_text(encoding="utf-8")
    for marker in ("NEVER-EXPORT-THIS", "local-capture", "local-only", "toy-task-3", "toy-task-4", "never-copy",
                   "not-read.txt", "toy-event", "synthetic-test-attestation"):
        assert marker not in raw_records
    assert [row.body["id"] for row in records if row.kind == "task"] == ["toy-task-1", "toy-task-2"]
    dataset = next(row.body for row in records if row.kind == "dataset")
    assert dataset["taskIds"] == ["toy-task-2", "toy-task-1"]
    assert dataset["population"] == "Four synthetic tasks."
    assert dataset["lineage"]["sourceCheckout"] == CHECKOUT
    assert all(row.body["completeness"] == "unavailable" for row in records if row.kind == "run")
    assert not (output / "approval.json").exists()
    plan = ["--export", str(output), "--collection", COLLECTION]
    assert cli.main(["publish", "--dry-run", *plan]) == 0
    assert strict_json(capsys.readouterr().out)["approved"] is False
    assert cli.main(["verify", *plan]) == 2
    capsys.readouterr()
    assert cli.main(["approve", *plan, "--manifest-sha256", digest]) == 0
    capsys.readouterr()
    assert cli.main(["plan", *plan, "--show-record-ids"]) == 0
    planned = strict_json(capsys.readouterr().out)
    assert planned["approved"] is True
    task = next(row for row in records if row.kind == "task" and row.body["id"] == "toy-task-1")
    assert {"id": record_id("task", task.body, manifest.revisions[PROJECT], COLLECTION),
            "kind": "task", "project": PROJECT, "key": "toy-task-1"} in planned["records"]
    selection["records"].reverse()
    selection["attachments"].reverse()
    for row in selection["records"]:
        row["fields"].reverse()
    assert prepare(tmp_path, snapshot, selection, dry_run=True)["manifestSha256"] == digest
    assert prepare(tmp_path, snapshot, selection)["manifestSha256"] == digest
    assert (output / "approval.json").is_file()


@pytest.mark.parametrize(("case", "message"), [
    ("provenance", "conflicts with the snapshot origin"),
    ("unsafe", "Unsafe export path"),
    ("unsafe_attachment", "Unsafe export path"),
    ("long_membership", "should have at most 25 items"),
    ("unknown_field", "fields unavailable"),
    ("missing_task", "task without its own authorization"),
    ("missing_study", "study without its own authorization"),
    ("missing_member", "member without its own authorization"),
    ("not_a_member", "must belong to the source dataset"),
    ("invalid_record_field", "Invalid task record field"),
    ("altered_attachment", "approved length or digest"),
    ("wildcard", "should match pattern"),
])
def test_ineligible_projection_aborts_without_partially_preparing(tmp_path, case, message):
    snapshot, selection = fixture(tmp_path)
    if case == "provenance":
        selection_row(selection, "toy-task-1")["receipt"]["artifactSha256"] = "e" * 64
    elif case == "unsafe":
        snapshot["origins"][f"task/{PROJECT}/toy-task-1"]["path"] = "../toy.txt"
    elif case == "unsafe_attachment":
        selection["attachments"][0]["file"]["path"] = "../toy.txt"
    elif case == "long_membership":
        selection_row(selection, "toy-dataset")["members"] = [f"toy-task-{i}" for i in range(26)]
    elif case == "unknown_field":
        selection_row(selection, "toy-task-1")["fields"].append("restrictedField")
    elif case == "missing_task":
        selection_row(selection, "toy-task-1")["authorization"]["custody"] = "pending"
    elif case == "missing_study":
        selection_row(selection, "toy-study")["authorization"]["redistribution"] = "denied"
    elif case == "missing_member":
        selection_row(selection, "toy-dataset")["members"].append("toy-task-4")
    elif case == "not_a_member":
        selection_row(selection, "toy-dataset")["members"].append("outside-dataset")
    elif case == "invalid_record_field":
        local_row(snapshot, "toy-task-1")["version"] = 2
    elif case == "altered_attachment":
        (tmp_path / "toy.txt").write_bytes(b"Changed report")
    elif case == "wildcard":
        selection_row(selection, "toy-task-1")["id"] = "*"
    with pytest.raises(ValueError, match=message):
        prepare(tmp_path, snapshot, selection)
    assert not (tmp_path / "review").exists()


def test_binding_exact_snapshot_bytes_and_zero_authorization(tmp_path):
    snapshot, selection = fixture(tmp_path)
    source, options = inputs(tmp_path, snapshot, selection)
    source.write_bytes(source.read_bytes() + b" ")
    with pytest.raises(ValueError, match="Snapshot bytes differ"):
        prepare_review(source, options, COLLECTION, tmp_path / "review")
    selection["attachments"] = []
    for entry in selection["records"]:
        entry["authorization"]["redistribution"] = "denied"
    report = prepare(tmp_path, snapshot, selection)
    assert report["manifestSha256"] is None
    assert report["exportedByKind"] == {}
    assert not (tmp_path / "review").exists()


@pytest.mark.parametrize("status", ["failed", "interrupted", "error"])
def test_unsuccessful_runs_stay_local(tmp_path, status):
    snapshot, selection = fixture(tmp_path)
    local_row(snapshot, "toy-run-1")["sourceStatus"] = status
    report = prepare(tmp_path, snapshot, selection, dry_run=True)
    assert report["blockedByReason"]["successfulRunRequired"] == 1
    assert report["eligibleByKind"]["run"] == 1


@pytest.mark.parametrize(("status", "grade", "coverage"), [
    ("failed", False, "unavailable"),
    ("truncated", True, "partial"),
    ("ungraded", None, "unavailable"),
])
def test_explicit_summary_approval_keeps_native_outcomes_without_trace(tmp_path, status, grade, coverage):
    snapshot, selection = fixture(tmp_path)
    local_row(snapshot, "toy-run-1").update(
        status=status, sourceStatus=status, validGrade=grade, termination=status, completeness=coverage,
    )
    selection_row(selection, "toy-run-1")["summaryOnly"] = True
    prepare(tmp_path, snapshot, selection)
    _, rows, _ = validate(tmp_path / "review")
    run = next(row.body for row in rows if row.body.get("id") == "toy-run-1")
    assert (run["sourceStatus"], run["validGrade"], run["termination"]) == (status, grade, status)
    assert run["completeness"] == "unavailable" and "traceDetail" not in run
    assert not any(row.kind == "event" for row in rows)


def select_preview(snapshot, selection, path="inputs/report.txt", body="Sample heading\n"):
    local_row(snapshot, "toy-task-1")["previews"] = [
        {"path": path, "text": body, "bytes": len(body.encode())},
        {"path": "inputs/other.txt", "text": "Unselected workspace file", "bytes": 25},
    ]
    entry = selection_row(selection, "toy-task-1")
    requested = dict(path=path, textSha256=sha256(body.encode()).hexdigest(),
                     visibility="agent_visible_non_heldout", authorization=deepcopy(AUTHORIZED))
    entry["workspacePreviews"] = [requested]
    return requested


def test_only_individually_approved_visible_workspace_files_are_prepared(tmp_path):
    snapshot, selection = fixture(tmp_path)
    selected = select_preview(snapshot, selection)
    selection_row(selection, "toy-task-1")["workspacePreviews"].append({
        **selected, "path": "inputs/other.txt", "authorization": {**AUTHORIZED, "redistribution": "pending"},
    })
    report = prepare(tmp_path, snapshot, selection)
    assert report["workspacePreviewCount"] == 1
    assert report["workspacePreviewBlockedByReason"] == {"redistributionPending": 1}
    _, records, _ = validate(tmp_path / "review")
    task = next(row.body for row in records if row.body.get("id") == "toy-task-1")
    assert task["previews"] == [{"path": "inputs/report.txt", "text": "Sample heading\n", "bytes": 15}]
    assert "Unselected workspace file" not in (tmp_path / "review/records.jsonl").read_text()


@pytest.mark.parametrize("case", ["verified", "heldout", "changed_manifest", "changed_policy", "different_task"])
def test_standalone_workspace_demo_requires_its_exact_reviewed_source(tmp_path, case):
    from explorer_ingest.validation import swg_smoke_source

    source = swg_smoke_source()
    snapshot, selection = fixture(tmp_path)
    task = local_row(snapshot, "toy-task-1")
    entry = selection_row(selection, "toy-task-1")
    origin = snapshot["origins"][f"task/{PROJECT}/toy-task-1"]
    task_id = "unrelated-demo" if case == "different_task" else source["taskId"]
    task.update(id=task_id, split="heldout" if case == "heldout" else None,
                family=source["family"], environment=source["environment"],
                seed=source["seed"], difficulty=str(source["difficulty"]),
                workspaceDemo=dict(schemaVersion="1.0",
                                   manifestSha256="0" * 64 if case == "changed_manifest" else origin["sha256"],
                                   policySha256="0" * 64 if case == "changed_policy" else source["policySha256"]))
    origin["checkout"] = source["checkout"]
    entry["id"] = task_id
    entry["receipt"]["sourceCheckout"] = source["checkout"]
    snapshot.update(records=[dict(kind="task", body=task)], origins={f"task/{PROJECT}/{task_id}": origin})
    selection.update(records=[entry], attachments=[])
    if case != "verified":
        with pytest.raises(ValueError, match="verified workspace demonstration"):
            prepare(tmp_path, snapshot, selection)
        assert not (tmp_path / "review").exists()
        return
    report = prepare(tmp_path, snapshot, selection)
    assert report["workspacePreviewCount"] == 1
    _, records, _ = validate(tmp_path / "review")
    prepared = next(row.body for row in records if row.kind == "task")
    assert prepared["split"] is None and prepared["workspaceDemo"] == task["workspaceDemo"]


@pytest.mark.parametrize(("case", "message"), [
    ("heldout", "known non-held-out"),
    ("unknown_split", "known non-held-out"),
    ("reference_answer", "outside the visible text projection"),
    ("unsafe_path", "Unsafe export path"),
    ("changed_text", "differs from its approved digest"),
    ("absent", "one exact visible snapshot file"),
])
def test_workspace_preview_rejects_unbound_or_ineligible_material(tmp_path, case, message):
    snapshot, selection = fixture(tmp_path)
    path = {"reference_answer": "reference/answer.txt", "unsafe_path": "../report.txt"}.get(case, "inputs/report.txt")
    selected = select_preview(snapshot, selection, path)
    source = local_row(snapshot, "toy-task-1")
    if case in {"heldout", "unknown_split"}:
        source["split"] = "heldout" if case == "heldout" else None
    elif case == "changed_text":
        selected["textSha256"] = "0" * 64
    elif case == "absent":
        selected["path"] = "inputs/nonexistent.txt"
    with pytest.raises(ValueError, match=message):
        prepare(tmp_path, snapshot, selection)
    assert not (tmp_path / "review").exists()


def test_pending_m17_run_is_blocked_even_with_summary_only_authorization(tmp_path):
    snapshot, selection = fixture(tmp_path)
    run = local_row(snapshot, "toy-run-1")
    run.update(project="policy-shift", study="local-policy-m17", task=None, completeness="partial")
    entry = selection_row(selection, "toy-run-1")
    entry.update(project="policy-shift", summaryOnly=True)
    snapshot["records"] = [dict(kind="run", body=run)]
    selection.update(records=[entry], attachments=[])
    report = prepare(tmp_path, snapshot, selection)
    assert report["blockedByReason"] == {"sourceReleasePending": 1}
    assert report["manifestSha256"] is None


@pytest.mark.parametrize(("project", "identifier", "reason"), [
    ("policy-shift", "local-policy-m17", "sourceReleasePending"),
    ("offsec-gym", "toy-study", "descriptiveOnlyProject"),
])
def test_source_release_gate_is_independent_of_an_include_decision(tmp_path, project, identifier, reason):
    snapshot, selection = fixture(tmp_path)
    study = local_row(snapshot, "toy-study")
    study.update(project=project, id=identifier)
    snapshot["records"] = [dict(kind="study", body=study)]
    entry = selection_row(selection, "toy-study")
    entry.update(project=project, id=identifier)
    selection.update(records=[entry], attachments=[])
    report = prepare(tmp_path, snapshot, selection)
    assert report["blockedByReason"] == {reason: 1}
    assert report["manifestSha256"] is None


def test_corrections_bind_distinct_snapshot_identities_to_same_code(tmp_path):
    snapshot, selection = fixture(tmp_path)
    old = prepare(tmp_path, snapshot, selection, name="before")
    original, records, _ = validate(tmp_path / "before")
    task = next(row for row in records if row.kind == "task" and row.body["id"] == "toy-task-1")
    old_id = record_id(task.kind, task.body, original.revisions[PROJECT], COLLECTION)
    selection_row(selection, task.body["id"])["previousRecordId"] = old_id
    with pytest.raises(ValueError, match="distinct immutable record identity"):
        prepare(tmp_path, snapshot, selection, name="same-id")
    selection["snapshotId"] = "toy-snapshot-b"
    local_row(snapshot, "toy-task-1")["title"] = "Corrected toy task"
    new = prepare(tmp_path, snapshot, selection, name="after")
    assert old["manifestSha256"] != new["manifestSha256"]
    corrected, revised_rows, _ = validate(tmp_path / "after")
    assert original.revisions == corrected.revisions
    assert corrected.reviewRelease.corrections[0].previousRecordId == old_id
    revised = next(row for row in revised_rows if row.kind == "task" and row.body["id"] == "toy-task-1")
    assert record_id(revised.kind, revised.body, original.revisions[PROJECT], COLLECTION) != old_id
    assert task.body["title"] == "Toy Task 1"


if __name__ == "__main__":
    from argparse import ArgumentParser

    parser = ArgumentParser(description="Write synthetic snapshot, selection template and attachment for R1 QA.")
    parser.add_argument("folder", type=Path)
    parser.add_argument("--collection", default=COLLECTION)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    snapshot, selection = fixture(args.folder)
    selection["collection"] = args.collection
    inputs(args.folder, snapshot, selection)
