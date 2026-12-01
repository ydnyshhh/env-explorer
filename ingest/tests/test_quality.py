"""Strict report validation with invented measurements and record identities."""

import copy
import hashlib
import json

import pytest

from explorer_ingest.quality import assert_review_qa, parse_quality_report
from explorer_ingest.validation import Record


def report_data():
    return {
        "schemaVersion": "reviewer-qa/1.0",
        "reportId": "format-check",
        "project": "synthetic-workspace-gym",
        "datasetId": "fixture-dataset",
        "sourceCheckout": "a" * 40,
        "snapshotId": "fictional-snapshot",
        "snapshotSha256": "b" * 64,
        "checks": [{
            "id": "zero-rows",
            "dimension": "task_correctness",
            "title": "Fixture output rows",
            "method": "Count fixture rows.",
            "status": "fail",
            "protocol": None,
            "population": "One invented task.",
            "limitations": "Fictional evidence for contract tests.",
            "taskId": "fixture-task",
            "metric": {"group": "fixture", "label": "Accepted rows", "unit": "fraction",
                       "value": 0, "numerator": 0, "denominator": 1},
        }],
    }


def encode(report):
    return json.dumps(report).encode()


def record(kind, body):
    return Record(kind=kind, body=body, classification="approved_reviewer")


def attachment(report=None):
    data = encode(report or report_data())
    digest = hashlib.sha256(data).hexdigest()
    lineage = {key: report_data()[key] for key in ("sourceCheckout", "snapshotId", "snapshotSha256")}
    base = {"project": "synthetic-workspace-gym", "lineage": lineage}
    identifier = "review-qa-v1-format-check"
    dataset = record("dataset", {**base, "id": "fixture-dataset", "taskIds": ["fixture-task"], "artifactIds": [identifier]})
    task = record("task", {**base, "lineage": dict(lineage), "id": "fixture-task", "split": "demo"})
    artifact = record("artifact", {**base, "id": identifier, "format": "json", "bytes": len(data), "sha256": digest,
                                   "lineage": {**lineage, "artifactSha256": digest}})
    return [dataset, task, artifact], {f"blobs/{digest}.json": data}.__getitem__


def test_report_distinguishes_measured_zero_from_missing():
    report = report_data()
    assert parse_quality_report(encode(report))["checks"][0]["metric"]["value"] == 0
    report["checks"][0]["metric"].update(value=None, numerator=None, denominator=0, missingReason="No eligible rows")
    missing = parse_quality_report(encode(report))["checks"][0]["metric"]
    assert missing["value"] is None and missing["denominator"] == 0
    report["checks"][0]["metric"]["value"] = 0
    with pytest.raises(ValueError, match="measurement"):
        parse_quality_report(encode(report))


def test_report_rejects_unknown_fields_duplicate_checks_and_oversized_input():
    report = report_data()
    report["checks"][0]["unsupported"] = "fictional"
    with pytest.raises(ValueError, match="contract"):
        parse_quality_report(encode(report))
    report = report_data()
    report["checks"].append(copy.deepcopy(report["checks"][0]))
    with pytest.raises(ValueError, match="Duplicate"):
        parse_quality_report(encode(report))
    with pytest.raises(ValueError, match="byte limit"):
        parse_quality_report(b" " * 128_001)
    report = report_data()
    report["checks"][0]["metric"]["unit"] = "count"
    with pytest.raises(ValueError, match="contract"):
        parse_quality_report(encode(report).replace(b'"value": 0', b'"value": 1e999'))


def test_report_closure_requires_one_approved_dataset_owner():
    records, read = attachment()
    assert_review_qa(records, read)
    records[1].body["artifactIds"] = records[0].body["artifactIds"]
    with pytest.raises(ValueError, match="dataset owner"):
        assert_review_qa(records, read)
    records[1].body.pop("artifactIds")
    records[0].classification = "public_documentation"
    with pytest.raises(ValueError, match="dataset owner"):
        assert_review_qa(records, read)


@pytest.mark.parametrize("mutation", ["heldout", "outside-membership", "stale-task-snapshot", "unapproved-task"])
def test_report_requires_current_eligible_task_membership(mutation):
    records, read = attachment()
    dataset, task, _ = records
    if mutation == "heldout":
        task.body["split"] = "heldout"
    elif mutation == "outside-membership":
        dataset.body["taskIds"] = []
    elif mutation == "stale-task-snapshot":
        task.body["lineage"]["snapshotSha256"] = "c" * 64
    else:
        task.classification = "public_documentation"
    with pytest.raises(ValueError, match="eligible dataset"):
        assert_review_qa(records, read)


def test_report_cannot_claim_another_dataset_or_attachment_receipt():
    report = {**report_data(), "datasetId": "fictional-other-dataset"}
    records, read = attachment(report)
    with pytest.raises(ValueError, match="scope differs"):
        assert_review_qa(records, read)
    records, read = attachment()
    records[2].body["lineage"]["artifactSha256"] = "c" * 64
    with pytest.raises(ValueError, match="matching snapshot receipt"):
        assert_review_qa(records, read)
