"""Validate the approved, bounded subset of a successful run's event data."""

from functools import lru_cache
from hashlib import sha256

from jsonschema import Draft202012Validator, FormatChecker

from .adapters import ROOT, identity
from .validation import scan, strict_json

MAX_TRACE_BYTES = 2_000_000
SUCCESS_STATUSES = ("completed", "submitted", "reference_replayed")
SUCCESS_TERMINATIONS = (None, "submitted", "completed", "has_final_env_response")
TRACE_VERSION = "review-trace/1.0"


def trace_eligible(run):
    return (run["project"] != "offsec-gym" and run.get("validGrade") is True
            and run.get("sourceStatus") in SUCCESS_STATUSES and run.get("termination") in SUCCESS_TERMINATIONS)


@lru_cache
def trace_schema(name):
    return strict_json((ROOT / f"packages/contracts/v1.1/trace-{name}.schema.json").read_bytes())


def parse_trace(data, project, run):
    if len(data) > MAX_TRACE_BYTES:
        raise ValueError("Trace detail exceeds the reviewer byte limit")
    bundle = strict_json(data)
    validator = Draft202012Validator(trace_schema("bundle"), format_checker=FormatChecker())
    if not validator.is_valid(bundle):
        raise ValueError("Invalid reviewer trace detail bundle")
    if (bundle["project"], bundle["run"]) != (project, run):
        raise ValueError("Trace detail belongs to a different run")
    last = -1
    calls = set()
    for event in bundle["events"]:
        sequence = event["sequence"]
        if sequence <= last:
            raise ValueError("Trace event sequences must be unique and ordered")
        last = sequence
        if event["category"] == "Tool call":
            calls.add(sequence)
        if "requestSequence" in event and (event["category"] != "Tool result" or event["requestSequence"] not in calls):
            raise ValueError("Trace result refers to an unavailable tool call")
    scan(bundle)
    return bundle


def detail_manifest(bundle, artifact_id, data):
    events = bundle["events"]
    return {
        "schemaVersion": "1.0", "run": bundle["run"], "artifactId": artifact_id, "sha256": sha256(data).hexdigest(), "bytes": len(data),
        "firstSequence": events[0]["sequence"], "lastSequence": events[-1]["sequence"], "eventCount": len(events),
        "completeness": bundle["completeness"], "projectionVersion": TRACE_VERSION,
    }


def trace_event_body(run, attachment, event):
    from .validation import SOURCE_KEY
    import re

    identifier = f"{run['id']}-event-{event['sequence']}"
    if not re.fullmatch(SOURCE_KEY, identifier):
        # Keep long run identifiers usable without truncation collisions.
        identifier = f"event-{sha256(run['id'].encode()).hexdigest()}-{event['sequence']}"
    return {
        "project": run["project"], "id": identifier, "source": run["source"], "lineage": attachment["lineage"],
        "run": run["id"], **{key: event[key] for key in ("sequence", "category", "summary", "elapsed", "timestamp", "outcome")},
    }


def assert_review_traces(records, read_file):
    by_identity = {identity(record.kind, record.body): record for record in records}
    run_events = {}
    for record in records:
        if record.kind == "event":
            body = record.body
            run_events.setdefault((body["project"], body["run"]), {})[body["sequence"]] = body
    trace_runs = set()
    for record in records:
        if record.kind != "run" or "traceDetail" not in record.body:
            continue
        body = record.body
        project, run = body["project"], body["id"]
        detail = body["traceDetail"]
        artifact = by_identity.get(("artifact", project, detail["artifactId"]))
        if (not trace_eligible(body) or artifact is None or artifact.body.get("traceRun") != run
                or artifact.body["format"] != "json" or detail["completeness"] != body["completeness"]):
            raise ValueError("Reviewer trace requires a successful run and exact owned artifact")
        data = read_file(f"blobs/{artifact.body['sha256']}.json")
        bundle = parse_trace(data, project, run)
        if detail != detail_manifest(bundle, artifact.body["id"], data):
            raise ValueError("Trace detail does not match its approved digest or event range")
        expected = {event["sequence"]: trace_event_body(body, artifact.body, event) for event in bundle["events"]}
        if run_events.get((project, run)) != expected:
            raise ValueError("Reviewer event summaries differ from their approved bundle")
        trace_runs.add((project, run))
    if set(run_events) != trace_runs:
        raise ValueError("Reviewer events require an approved trace bundle")
