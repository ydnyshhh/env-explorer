"""Validate reserved dataset quality report blobs during reviewer export."""

from functools import lru_cache

from jsonschema import Draft202012Validator

from .adapters import ROOT
from .validation import scan, strict_json

QUALITY_REPORT_BYTES = 128_000
QUALITY_REPORT_PREFIX = "review-qa-v1-"


@lru_cache
def quality_report_validator():
    schema = ROOT / "packages/contracts/v1.1/quality-report.schema.json"
    return Draft202012Validator(strict_json(schema.read_bytes()))


def parse_quality_report(data):
    if len(data) > QUALITY_REPORT_BYTES:
        raise ValueError("Approved quality report exceeds its byte limit")
    report = strict_json(data)
    if not quality_report_validator().is_valid(report):
        raise ValueError("Invalid approved quality report contract")
    identities = set()
    task_ids = {check["taskId"] for check in report["checks"] if "taskId" in check}
    if len(task_ids) > 25:
        raise ValueError("Approved quality report exceeds its task scope limit")
    for check in report["checks"]:
        if check["id"] in identities:
            raise ValueError("Duplicate approved quality check")
        identities.add(check["id"])
        if any(check[field] is not None and check[field].strip() != check[field]
               for field in ("title", "method", "protocol", "population", "limitations")):
            raise ValueError("Approved quality text requires normalized whitespace")
        metric = check.get("metric")
        if metric:
            if any(metric[field].strip() != metric[field]
                   for field in ("group", "label", "unit", "missingReason") if field in metric):
                raise ValueError("Approved quality metric requires normalized whitespace")
            value, numerator, denominator = (metric[key] for key in ("value", "numerator", "denominator"))
            if ((metric["unit"] == "fraction" and value is not None and not 0 <= value <= 1)
                    or (denominator == 0 and value is not None)
                    or (numerator is not None and (denominator is None or numerator > denominator))):
                raise ValueError("Invalid approved quality measurement")
    scan(report)
    return report


def assert_review_qa(records, read_file):
    owners = {}
    tasks = {}
    for record in records:
        body = record.body
        if record.kind == "task":
            tasks[(body["project"], body["id"])] = record
        if record.kind in ("task", "dataset"):
            for attachment_id in body.get("artifactIds", []):
                if attachment_id.startswith(QUALITY_REPORT_PREFIX):
                    owners.setdefault((body["project"], attachment_id), []).append(record)

    for record in records:
        artifact = record.body
        if record.kind != "artifact" or not artifact["id"].startswith(QUALITY_REPORT_PREFIX):
            continue
        project, identifier = artifact["project"], artifact["id"]
        links = owners.get((project, identifier), [])
        if (record.classification != "approved_reviewer" or len(links) != 1 or links[0].kind != "dataset"
                or links[0].classification != "approved_reviewer" or artifact["format"] != "json"
                or "traceRun" in artifact or artifact["bytes"] > QUALITY_REPORT_BYTES):
            raise ValueError("Approved quality report requires one authorized dataset owner")
        dataset = links[0].body
        lineage = dataset.get("lineage", {})
        receipt = artifact.get("lineage", {})
        keys = ("sourceCheckout", "snapshotId", "snapshotSha256")
        if (not all(lineage.get(key) and receipt.get(key) == lineage[key] for key in keys)
                or receipt.get("artifactSha256") != artifact["sha256"]):
            raise ValueError("Approved quality report requires a matching snapshot receipt")
        report = parse_quality_report(read_file(f"blobs/{artifact['sha256']}.json"))
        if (identifier != QUALITY_REPORT_PREFIX + report["reportId"] or project != report["project"]
                or dataset["id"] != report["datasetId"] or any(report[key] != lineage[key] for key in keys)):
            raise ValueError("Approved quality report scope differs from its dataset")
        for check in report["checks"]:
            task_id = check.get("taskId")
            if task_id is None:
                continue
            task = tasks.get((project, task_id))
            if (task_id not in dataset.get("taskIds", []) or task is None
                    or task.classification != "approved_reviewer" or task.body.get("split") == "heldout"
                    or any(task.body.get("lineage", {}).get(key) != report[key] for key in keys)):
                raise ValueError("Approved quality report task is outside the eligible dataset")
