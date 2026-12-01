"""Synthetic two-pass kit fixture and offline preparation/verification tests."""

from copy import deepcopy
from pathlib import Path
from zipfile import ZIP_BZIP2, ZipFile, ZipInfo

import pytest
from pydantic import ValidationError

from explorer_ingest.cli import main
from explorer_ingest.remote import request_rows
from explorer_ingest.review import prepare_review
from explorer_ingest.reviewer_kits import KitIndex, check_path_set, digest, pack_kit, prepare_kit, verify_kit
from explorer_ingest.validation import canonical, strict_json, validate
from test_prepare_review import AUTHORIZED, COLLECTION, PROJECT, inputs, local_row, selection_row
from test_review_trace import trace_fixture, with_anatomy, write_local_metadata, write_trace

KIT_ID = "format-demo"
DATASET = "toy-dataset"


def basis_fixture(folder, collection=COLLECTION, *, heldout=False):
    snapshot, selection, bundle = trace_fixture(folder)
    with_anatomy(snapshot, selection)
    if heldout:
        local_row(snapshot, "toy-task-2")["split"] = "heldout"
    write_trace(folder, selection, bundle)
    selection["collection"] = collection
    source, options = inputs(folder, snapshot, selection)
    receipt = selection_row(selection, DATASET)["receipt"]
    qa = canonical(dict(schemaVersion="reviewer-qa/1.0", reportId="format-check", project=PROJECT,
                        datasetId=DATASET, sourceCheckout=receipt["sourceCheckout"], snapshotId=selection["snapshotId"],
                        snapshotSha256=digest(source.read_bytes()), checks=[dict(
                            id="format-one", dimension="task_correctness", title="Synthetic reference qualification",
                            method="Compare the synthetic formatted headings to the toy task contract.", status="pass",
                            taskId="toy-task-1", protocol="Synthetic reference check", population="One synthetic task",
                            limitations="Synthetic verification fixture only.",
                        )]))
    (folder / "toy-quality.json").write_bytes(qa)
    selection["attachments"].append(dict(project=PROJECT, id="review-qa-v1-format-check", ownerKind="dataset",
        ownerId=DATASET, classification="approved_reviewer", authorization=deepcopy(AUTHORIZED),
        format="json", title="Synthetic reference qualification", artifactId="toy-quality",
        file=dict(path="toy-quality.json", bytes=len(qa), sha256=digest(qa))))
    source, options = inputs(folder, snapshot, selection)
    basis = folder / "basis"
    report = prepare_review(source, options, collection, basis, attachments_root=folder)
    kit = dict(schemaVersion="reviewer-kit-selection/1.0", candidateSha256=report["manifestSha256"],
               kitId=KIT_ID, project=PROJECT, datasetId=DATASET, title="Synthetic formatting kit",
               purpose="Inspect the selected synthetic report-formatting task evidence.", licenseNote="Synthetic fixture for testing.",
               limitations=["Task scope is the explicitly prepared synthetic selection."],
               taskIds=["toy-task-1", "toy-task-2"], runIds=["toy-run-2"],
               derive=["readme", "dataset_card", "task_samples", "run_summaries"],
               workspaceFiles=[dict(taskId="toy-task-1", path="inputs/report.txt")],
               artifacts=[dict(artifactId="toy-attachment", path="tasks/visible-workspaces/toy-task-1/notes.txt",
                               ownerKind="task", ownerId="toy-task-1"),
                          dict(artifactId="review-qa-v1-format-check", path="evaluation/approved-qa-results.json",
                               ownerKind="dataset", ownerId=DATASET)])
    return snapshot, selection, bundle, kit


def build_sample_fixture(folder, collection=COLLECTION):
    snapshot, selection, bundle, kit = basis_fixture(folder, collection)
    (folder / "kit-selection.json").write_bytes(canonical(kit))
    kit_dir = folder / "kit-candidate"
    plan = prepare_kit(folder / "basis", folder / "kit-selection.json", kit_dir)
    # Explicit synthetic approval of the separate per-file review requests.
    for request in plan["attachmentRequests"]:
        request = deepcopy(request)
        request["authorization"] = deepcopy(AUTHORIZED)
        request["file"]["path"] = "kit-candidate/" + request["file"]["path"]
        selection["attachments"].append(request)
    source, options = inputs(folder, snapshot, selection)
    report = prepare_review(source, options, collection, folder / "review", attachments_root=folder)
    manifest, records, sha = validate(folder / "review")
    write_local_metadata(folder, records, bundle)
    (folder / "hosted-rpc.json").write_bytes(canonical(dict(collection_slug=collection, manifest_digest=sha,
        manifest_body=manifest.model_dump(), payload=request_rows(manifest, records))))
    (folder / "preparation-report.json").write_bytes(canonical(report))
    receipt = pack_kit(folder / "review", PROJECT, KIT_ID, folder / "kit.zip")
    (folder / "kit-receipt.json").write_bytes(canonical(receipt))
    return snapshot, selection, kit, receipt


def test_synthetic_kit_two_pass_and_exact_archive(tmp_path):
    _, _, selection, receipt = build_sample_fixture(tmp_path)
    plan = prepare_kit(tmp_path / "basis", tmp_path / "kit-selection.json", tmp_path / "dry", dry_run=True)
    assert not (tmp_path / "dry").exists()
    assert plan["approvalCreated"] is False
    assert all("authorization" not in request for request in plan["attachmentRequests"])
    assert plan["kitManifestSha256"] == receipt["manifestSha256"]
    assert plan["artifactCount"] == receipt["files"] == 7
    assert selection["taskIds"] == ["toy-task-1", "toy-task-2"]
    assert not (tmp_path / "review" / "approval.json").exists()
    with ZipFile(tmp_path / "kit.zip") as zipped:
        assert zipped.namelist() == sorted(zipped.namelist())
        assert zipped.read("tasks/visible-workspaces/toy-task-1/inputs/report.txt") == b"Sample heading\n"
        assert zipped.read("tasks/visible-workspaces/toy-task-1/notes.txt") == b"Toy report\n"
        included = b"".join(zipped.read(name) for name in zipped.namelist())
        assert b"unapproved-anatomy-preview" not in included
        assert b"withheld-file" not in included
        assert b"NEVER-EXPORT-THIS" not in included
        index = strict_json(zipped.read("manifest.json"))
        assert index["scope"]["runIds"] == ["toy-run-2"]
        assert len(index["basis"]["studies"]) == 1
    assert main(["verify-kit", "--file", str(tmp_path / "kit.zip"), "--manifest-sha256", receipt["manifestSha256"]]) == 0
    pack_kit(tmp_path / "review", PROJECT, KIT_ID, tmp_path / "same.zip")
    assert (tmp_path / "kit.zip").read_bytes() == (tmp_path / "same.zip").read_bytes()


@pytest.mark.parametrize("change,reason", [
    ("candidate", "exact explicitly selected"), ("member", "exact selected members"),
    ("run", "requires an exact authorized task"), ("owner", "exact authorized owner"),
    ("withheld", "exact authorized owner"), ("preview", "unavailable in the approved projection"),
    ("collision", "duplicate, colliding, or conflicting"), ("path", "Unsafe kit member path"),
    ("offsec", "Input should be"),
])
def test_explicit_selection_rejects_invalid_scope_paths_and_withheld_entries(tmp_path, change, reason):
    _, _, _, selection = basis_fixture(tmp_path)
    if change == "candidate":
        selection["candidateSha256"] = "a" * 64
    elif change == "member":
        selection["taskIds"].append("toy-task-4")
    elif change == "run":
        selection["taskIds"] = ["toy-task-1"]
    elif change == "owner":
        selection["artifacts"][0]["ownerId"] = "toy-task-2"
    elif change == "withheld":
        selection["artifacts"][0]["artifactId"] = "withheld-file"
    elif change == "preview":
        selection["workspaceFiles"][0]["path"] = "inputs/other.txt"
    elif change == "collision":
        selection["artifacts"][0]["path"] = "readme.md"
    elif change == "path":
        selection["artifacts"][0]["path"] = "../notes.txt"
    else:
        selection["project"] = "offsec-gym"
    (tmp_path / "selection-kit.json").write_bytes(canonical(selection))
    with pytest.raises((ValueError, ValidationError), match=reason):
        prepare_kit(tmp_path / "basis", tmp_path / "selection-kit.json", tmp_path / "unavailable")
    assert not (tmp_path / "unavailable").exists()


def test_final_candidate_rejects_stale_records_or_missing_approval(tmp_path):
    snapshot, selection, _, _ = build_sample_fixture(tmp_path)
    changed = deepcopy(selection)
    selection_row(changed, "toy-task-1")["fields"].remove("prompt")
    source, options = inputs(tmp_path, snapshot, changed)
    with pytest.raises(ValueError, match="Kit basis no longer matches"):
        prepare_review(source, options, selection["collection"], tmp_path / "stale", attachments_root=tmp_path)
    changed = deepcopy(selection)
    artifact = next(item for item in changed["attachments"] if item["id"].startswith("review-kit-file-v1-"))
    artifact["authorization"]["decision"] = "withhold"
    source, options = inputs(tmp_path, snapshot, changed)
    with pytest.raises(ValueError, match="exact authorized owner"):
        prepare_review(source, options, selection["collection"], tmp_path / "missing", attachments_root=tmp_path)
    changed = deepcopy(selection)
    index = next(item for item in changed["attachments"] if item["id"] == "review-kit-v1-format-demo")
    index["authorization"]["decision"] = "withhold"
    source, options = inputs(tmp_path, snapshot, changed)
    with pytest.raises(ValueError, match="require their exact authorized index"):
        prepare_review(source, options, selection["collection"], tmp_path / "orphaned", attachments_root=tmp_path)
    assert not (tmp_path / "stale").exists() and not (tmp_path / "missing").exists()


def test_heldout_candidate_metadata_cannot_be_selected_to_a_kit(tmp_path):
    _, _, _, selection = basis_fixture(tmp_path, heldout=True)
    options = tmp_path / "selection-kit.json"
    options.write_bytes(canonical(selection))
    with pytest.raises(ValueError, match="eligible authorized task"):
        prepare_kit(tmp_path / "basis", options, tmp_path / "unavailable", dry_run=True)


def test_existing_extracted_kit_directory_verification(tmp_path):
    _, _, _, receipt = build_sample_fixture(tmp_path)
    directory = tmp_path / "contents"
    with ZipFile(tmp_path / "kit.zip") as archive:
        for path in archive.namelist():
            target = directory / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(path))
    assert verify_kit(directory, receipt["manifestSha256"]) == receipt
    (directory / "extra.txt").write_text("Unexpected", encoding="utf-8")
    with pytest.raises(ValueError, match="manifest member list"):
        verify_kit(directory)


def test_index_byte_budget_and_archive_path_conflicts(tmp_path):
    build_sample_fixture(tmp_path)
    data = strict_json((tmp_path / "kit-candidate/manifest.json").read_bytes())
    data["entries"][0]["bytes"] = 10_000_000
    with pytest.raises(ValueError, match="bounded content budget"):
        KitIndex.model_validate(data)
    for paths in (["a/file.txt", "A/other.txt"], ["readme.md", "readme.md/inside.txt"], ["AUX.txt"], ["C:/a.txt"], [".hidden"], ["inputs/solutions.txt"]):
        with pytest.raises(ValueError, match="path|restricted"):
            check_path_set(paths)


@pytest.mark.parametrize("kind", ["tampered", "duplicate", "undeclared", "traversal", "symlink", "codec"])
def test_offline_rejects_unsafe_or_changed_members(tmp_path, kind):
    _, _, _, receipt = build_sample_fixture(tmp_path)
    with ZipFile(tmp_path / "kit.zip") as archive:
        members = {name: archive.read(name) for name in archive.namelist()}
    with ZipFile(tmp_path / "bad.zip", "x") as archive:
        if kind == "duplicate":
            with pytest.warns(UserWarning, match="Duplicate name"):
                archive.writestr("README.md", members["README.md"])
                archive.writestr("README.md", members.pop("README.md"))
        elif kind == "undeclared":
            archive.writestr("other.txt", b"extra")
        elif kind == "traversal":
            archive.writestr("../other.txt", b"extra")
        elif kind == "tampered":
            members["README.md"] = b"changed"
        elif kind == "symlink":
            info = ZipInfo("README.md")
            info.create_system = 3
            info.external_attr = 0o120777 << 16
            archive.writestr(info, members.pop("README.md"))
        else:
            archive.writestr("README.md", members.pop("README.md"), compress_type=ZIP_BZIP2)
        for name, data in members.items():
            archive.writestr(name, data)
    with pytest.raises(ValueError):
        verify_kit(tmp_path / "bad.zip", receipt["manifestSha256"])


if __name__ == "__main__":
    from argparse import ArgumentParser

    parser = ArgumentParser(description="Create the synthetic two-pass reviewer kit and quality fixture.")
    parser.add_argument("folder", type=Path)
    parser.add_argument("--collection", default=COLLECTION)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    _, _, _, result = build_sample_fixture(args.folder, args.collection)
    print(canonical(result).decode(), end="")
