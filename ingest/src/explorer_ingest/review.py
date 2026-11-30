"""Prepare an exact reviewer projection without contacting a service."""

from collections import Counter
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Annotated, Literal
import re

from pydantic import Field

from .adapters import ADAPTERS, CATALOG, KINDS, identity
from .trace_details import MAX_TRACE_BYTES, detail_manifest, parse_trace, trace_eligible, trace_event_body
from .validation import (
    CHECKOUT, HEX, LOGICAL_ID, MAX_METADATA, MAX_OBJECT, SOURCE_KEY, STORAGE_CEILING, UUID_PATTERN, FileDigest,
    Strict, assert_closure, bounded, canonical, check_blob, confined, parse_record,
    scan, strict_json, validate, validate_payload,
)

DataKind = Literal["task", "run", "dataset", "study"]
SourceKey = Annotated[str, Field(pattern=SOURCE_KEY)]
SOURCE_KEY_PATTERN = re.compile(SOURCE_KEY)
LogicalId = Annotated[str, Field(pattern=LOGICAL_ID)]
Digest = Annotated[str, Field(pattern=HEX)]
PriorId = Annotated[str, Field(pattern=UUID_PATTERN)]
Project = Literal["policy-shift", "rewardhack-gym", "synthetic-workspace-gym", "offsec-gym"]

# Source links are selected from the committed catalog. Local paths, previews,
# trace contents, attachment references and dataset membership are never copied.
FIELDS = {
    "task": {
        "title", "environment", "family", "version", "seed", "difficulty", "split",
        "variant", "profile", "group", "evaluator", "protocol", "qa", "prompt", "observation", "evaluation",
    },
    "run": {"title", "study", "task", "status", "sourceStatus", "termination", "validGrade", "metrics",
            "modelRoute", "evaluator", "protocol", "cohort", "budget", "seed", "profile", "taskSuccess", "safetyOutcome",
            "finalDisposition", "policyWindows", "comparison"},
    "dataset": {"title", "population", "qualification", "split", "license", "format"},
    "study": {"title", "summary", "protocol", "limits", "model", "date", "metrics"},
}
PENDING_POLICY_RELEASE = {
    ("dataset", "local-policy-v1"), ("dataset", "local-policy-v2"),
    ("study", "local-policy-reference"), ("study", "local-policy-m17"),
}


class Authorization(Strict):
    decision: Literal["include", "withhold"]
    evidenceReview: Literal["cleared", "pending"]
    custody: Literal["confirmed", "pending"]
    redistribution: Literal["allowed", "pending", "denied"]
    reference: LogicalId

    def blocked_reason(self):
        if self.decision != "include":
            return "withheld"
        if self.evidenceReview != "cleared":
            return "evidenceReviewPending"
        if self.custody != "confirmed":
            return "custodyPending"
        if self.redistribution != "allowed":
            return "redistributionPending" if self.redistribution == "pending" else "redistributionDenied"
        return None


class SourceReceipt(Strict):
    artifactId: LogicalId
    artifactSha256: Digest
    sourceCheckout: str = Field(pattern=CHECKOUT)
    protocol: LogicalId


class SelectionEntry(Strict):
    kind: DataKind
    project: Project
    id: SourceKey
    classification: Literal["approved_reviewer"]
    authorization: Authorization
    fields: list[LogicalId] = Field(max_length=32)
    receipt: SourceReceipt | None = None
    members: list[SourceKey] | None = Field(default=None, max_length=25)
    previousRecordId: PriorId | None = None


class Attachment(Strict):
    project: Project
    id: SourceKey
    ownerKind: Literal["task", "dataset", "run"]
    ownerId: SourceKey
    classification: Literal["approved_reviewer"]
    authorization: Authorization
    format: Literal["txt", "csv", "json", "jsonl"]
    title: str = Field(min_length=1, max_length=800)
    file: FileDigest
    artifactId: LogicalId
    previousRecordId: PriorId | None = None
    previousEventRecordIds: dict[Annotated[str, Field(pattern=r"^(0|[1-9][0-9]{0,8})$")], PriorId] = Field(default_factory=dict, max_length=500)


class Selection(Strict):
    schemaVersion: Literal["1.0"]
    collection: str = Field(pattern=r"^[a-z0-9-]{1,64}$")
    snapshotId: LogicalId
    snapshotSha256: Digest
    records: list[SelectionEntry] = Field(max_length=5000)
    attachments: list[Attachment] = Field(default_factory=list, max_length=5000)


class SnapshotRow(Strict):
    kind: Literal["task", "run", "dataset", "study", "event"]
    body: dict


class LocalSnapshot(Strict):
    schemaVersion: Literal["1.0"]
    collection: Literal["local-research"]
    records: list[SnapshotRow] = Field(max_length=20000)
    origins: dict[str, dict]
    datasetMembers: dict[str, list[SourceKey]] = Field(default_factory=dict)
    traceBundles: dict[str, Digest] = Field(default_factory=dict)


class LocalOrigin(Strict):
    path: str
    sha256: Digest
    checkout: str = Field(pattern=CHECKOUT)
    line: int | None = Field(default=None, gt=0)


def lineage(selection: Selection, receipt: SourceReceipt) -> dict:
    return {
        "schemaVersion": "1.0", "snapshotId": selection.snapshotId,
        "snapshotSha256": selection.snapshotSha256, "projectionVersion": "prepare-review/1.0",
        **receipt.model_dump(),
    }


def public_rows():
    catalog = strict_json(CATALOG.read_bytes())
    return {
        identity(kind, body): {"kind": kind, "classification": "public_documentation", "body": body}
        for table, kind in KINDS.items() if kind in {"project", "environment", "study"}
        for body in catalog[table]
    }


def normalize(entry, local, snapshot, selection, public, snapshot_root):
    kind, project, key = entry.kind, entry.project, entry.id
    receipt = entry.receipt
    if receipt is None:
        raise ValueError("Authorized record requires a source receipt")
    origin = LocalOrigin.model_validate(snapshot.origins.get(f"{kind}/{project}/{key}"))
    confined(snapshot_root, origin.path)
    if (origin.sha256, origin.checkout) != (receipt.artifactSha256, receipt.sourceCheckout):
        raise ValueError("Selected source receipt conflicts with the snapshot origin")
    if not set(entry.fields) <= local.keys():
        raise ValueError("Selected field is missing from the snapshot")
    body = {field: local[field] for field in entry.fields}
    body.update(project=project, id=key, lineage=lineage(selection, receipt))

    # Pin a real public documentation anchor even when the evidence was captured
    # at a different checkout or the original artifact was never checked in.
    source = public[("project", project, project)]["body"]["source"]
    if kind == "task":
        environment_id = body.get("environment")
        environment = public.get(("environment", project, environment_id)) if isinstance(environment_id, str) else None
        if environment:
            source = environment["body"]["source"]
        body.update(previews=[], artifactIds=[])
        body.setdefault("prompt", "")
        body.setdefault("observation", "")
    elif kind == "run":
        body["completeness"] = "unavailable"
    elif kind == "study":
        if local.get("evidence") != "Local evidence":
            raise ValueError("Only local study evidence can be projected")
        body["evidence"] = "Approved aggregate"
    elif kind == "dataset":
        original = snapshot.datasetMembers.get(f"{project}/{key}", local.get("taskIds", []))
        if not isinstance(original, list) or not all(isinstance(member, str) for member in original):
            raise ValueError("Source dataset contains invalid member IDs")
        if not set(entry.members or []) <= set(original):
            raise ValueError("Approved dataset members must belong to the source dataset")
        body.update(taskIds=entry.members or [], artifactIds=[])
    body["source"] = source
    row = {"kind": kind, "classification": entry.classification, "body": body}
    parse_record(row, review=True)
    return row


def remember_correction(corrections, key, previous):
    if previous:
        kind, project, identifier = key
        corrections.append(dict(kind=kind, project=project, id=identifier, previousRecordId=previous))


def check_selection(entry):
    if len(entry.fields) != len(set(entry.fields)) or not set(entry.fields) <= FIELDS[entry.kind]:
        raise ValueError("Selection contains repeated fields or fields unavailable for this kind")
    if entry.kind == "dataset":
        if entry.members is None or len(entry.members) != len(set(entry.members)):
            raise ValueError("Dataset selection requires explicit unique member IDs")
    elif entry.members is not None:
        raise ValueError("Only a dataset selection can name members")


def project_rows(selection, snapshot, snapshot_root):
    public = public_rows()
    local_rows = {}
    for row in snapshot.records:
        key = identity(row.kind, row.body)
        project, source_key = row.body.get("project"), row.body.get("id")
        if (not isinstance(project, str) or project not in ADAPTERS or not isinstance(source_key, str)
                or not SOURCE_KEY_PATTERN.fullmatch(source_key) or key != (row.kind, project, source_key) or key in local_rows):
            raise ValueError("Snapshot contains an invalid or repeated record identity")
        local_rows[key] = row.body
    selected = set()
    rows = {}
    blocked = Counter()
    corrections = []
    for entry in selection.records:
        check_selection(entry)
        key = (entry.kind, entry.project, entry.id)
        if key in selected or key not in local_rows:
            raise ValueError("Selection contains a duplicate or unknown snapshot identity")
        selected.add(key)
        local = local_rows[key]
        reason = entry.authorization.blocked_reason()
        if entry.project == "offsec-gym":
            reason = "descriptiveOnlyProject"
        elif entry.project == "policy-shift" and (entry.kind, entry.id) in PENDING_POLICY_RELEASE:
            reason = "sourceReleasePending"
        elif entry.kind == "task" and local.get("qa") == "pending":
            reason = "sourceQaPending"
        elif entry.kind == "run" and (local.get("completeness") != "complete" or not trace_eligible(local)):
            reason = "successfulRunRequired"
        if reason:
            blocked[reason] += 1
            continue
        rows[key] = normalize(entry, local, snapshot, selection, public, snapshot_root)
        remember_correction(corrections, key, entry.previousRecordId)

    dependencies = set()
    for kind, project, key in rows:
        body = rows[(kind, project, key)]["body"]
        dependencies.add(("project", project, project))
        if kind == "task":
            dependencies.add(("environment", project, body.get("environment")))
        elif kind == "run":
            if body["task"] is not None and ("task", project, body["task"]) not in rows:
                raise ValueError("Selected run has a task without its own authorization")
            study = ("study", project, body.get("study"))
            if study not in rows:
                if study in local_rows:
                    raise ValueError("Selected run has a local study without its own authorization")
                dependencies.add(study)
        elif kind == "dataset" and any(("task", project, member) not in rows for member in body["taskIds"]):
            raise ValueError("Selected dataset has a member without its own authorization")
    if not dependencies <= public.keys():
        raise ValueError("Selected records have a missing public documentation dependency")
    for key in dependencies:
        rows[key] = public[key]
    input_counts = Counter(kind for kind, _, _ in local_rows)
    selected_counts = Counter(kind for kind, _, _ in selected)
    report = {
        "inputByKind": dict(input_counts),
        "selectedByKind": dict(selected_counts),
        "unselectedByKind": dict(input_counts - selected_counts),
        "blockedByReason": dict(sorted(blocked.items())),
        "publicDependenciesByKind": dict(Counter(kind for kind, _, _ in dependencies)),
    }
    return rows, corrections, report


def add_attachments(selection, rows, corrections, attachments_root):
    blobs = {}
    total_bytes = 0
    seen = set()
    blocked = Counter()
    for item in selection.attachments:
        key = ("artifact", item.project, item.id)
        if key in seen:
            raise ValueError("Duplicate attachment identity")
        seen.add(key)
        reason = item.authorization.blocked_reason()
        if item.project == "offsec-gym" or reason:
            blocked["descriptiveOnlyProject" if item.project == "offsec-gym" else reason] += 1
            continue
        parent = rows.get((item.ownerKind, item.project, item.ownerId))
        if parent is None:
            raise ValueError("Attachment owner requires its own authorization")
        if attachments_root is None:
            raise ValueError("Authorized attachments require --attachments-root")
        trace = item.ownerKind == "run"
        if trace and (item.format != "json" or item.file.bytes > MAX_TRACE_BYTES or "traceDetail" in parent["body"]):
            raise ValueError("Each run supports one bounded reviewer trace JSON attachment")
        if not trace and item.previousEventRecordIds:
            raise ValueError("Only trace attachments can replace prior event records")
        scan(item.file.path)
        path = confined(attachments_root, item.file.path)
        if path.suffix != "." + item.format:
            raise ValueError("Attachment name does not match its declared format")
        digest = item.file.sha256
        blob_name = f"blobs/{digest}.{item.format}"
        if blob_name not in blobs:
            total_bytes += item.file.bytes
            if total_bytes > STORAGE_CEILING:
                raise ValueError("Attachment bytes exceed the existing storage ceiling")
        data = bounded(path, MAX_TRACE_BYTES if trace else MAX_OBJECT)
        if len(data) != item.file.bytes or sha256(data).hexdigest() != digest:
            raise ValueError("An attachment differs from its approved length or digest")
        check_blob(data, item.format)
        if item.format == "json":
            scan(strict_json(data))
        elif item.format == "jsonl":
            for line in data.splitlines():
                scan(strict_json(line))
        checkout = rows[("project", item.project, item.project)]["body"]["sha"]
        source_scope = f"{item.project}/{checkout}" + (f"/trace/{item.ownerId}" if trace else "")
        scope = sha256(source_scope.encode()).hexdigest()
        body = parent["body"]
        receipt = SourceReceipt(
            artifactId=item.artifactId, artifactSha256=digest, sourceCheckout=body["lineage"]["sourceCheckout"],
            protocol=body["lineage"]["protocol"],
        )
        artifact_body = {
            "project": item.project, "id": item.id, "source": body["source"], "title": item.title,
            "bucket": "research-artifacts", "objectPath": f"approved/{selection.collection}/{scope}/{digest}.{item.format}",
            "bytes": len(data), "sha256": digest, "format": item.format, "lineage": lineage(selection, receipt),
        }
        if trace:
            bundle = parse_trace(data, item.project, item.ownerId)
            body["traceDetail"] = detail_manifest(bundle, item.id, data)
            body["completeness"] = bundle["completeness"]
            artifact_body["traceRun"] = item.ownerId
            event_sequences = {str(event["sequence"]) for event in bundle["events"]}
            if not item.previousEventRecordIds.keys() <= event_sequences:
                raise ValueError("Trace correction names an absent new event")
            for event in bundle["events"]:
                event_body = trace_event_body(body, artifact_body, event)
                event_key = identity("event", event_body)
                rows[event_key] = {"kind": "event", "classification": item.classification, "body": event_body}
                remember_correction(corrections, event_key, item.previousEventRecordIds.get(str(event["sequence"])))
        else:
            body["artifactIds"].append(item.id)
        rows[key] = {"kind": "artifact", "classification": item.classification, "body": artifact_body}
        blobs[blob_name] = data
        remember_correction(corrections, key, item.previousRecordId)
    for row in rows.values():
        if "artifactIds" in row["body"]:
            row["body"]["artifactIds"].sort()
    return blobs, dict(sorted(blocked.items()))


def export_bytes(rows, blobs, corrections, selection, selection_digest):
    ordered = [rows[key] for key in sorted(rows)]
    parsed = [parse_record(row, review=True) for row in ordered]
    counts = dict(Counter(row.kind for row in parsed))
    payload = {"records.jsonl": b"".join(canonical(row) for row in ordered), **blobs}
    manifest = canonical({
        "schemaVersion": "1.1", "adapterVersion": "1.1.0", "collection": selection.collection,
        "revisions": assert_closure(parsed, selection.collection), "counts": counts, "supersedes": {},
        "files": [dict(path=path, bytes=len(raw), sha256=sha256(raw).hexdigest()) for path, raw in sorted(payload.items())],
        "reviewRelease": {
            "snapshotId": selection.snapshotId, "snapshotSha256": selection.snapshotSha256,
            "selectionSha256": selection_digest,
            "corrections": sorted(corrections, key=lambda item: (item["kind"], item["project"], item["id"])),
        },
    })
    _, _, digest = validate_payload(manifest, payload.__getitem__)
    return {"manifest.json": manifest, **payload}, digest


def install_export(output: Path, files: dict[str, bytes], digest: str):
    if output.is_symlink() or output.is_junction():
        raise ValueError("Output cannot be a symlink or junction")
    if output.exists():
        if not output.is_dir() or validate(output)[2] != digest:
            raise ValueError("Output already contains a different export")
        return
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".prepare-review-", dir=output.parent) as temp:
        staging = Path(temp) / "export"
        for name, data in files.items():
            path = confined(staging, name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        staging.rename(output)


def prepare_review(snapshot_path, selection_path, collection, output, *, dry_run=False, attachments_root=None):
    selection_bytes = bounded(selection_path)
    selection = Selection.model_validate(strict_json(selection_bytes))
    if selection.collection != collection:
        raise ValueError("Selection collection differs from the requested collection")
    raw = bounded(snapshot_path, MAX_METADATA)
    if sha256(raw).hexdigest() != selection.snapshotSha256:
        raise ValueError("Snapshot bytes differ from the selection digest")
    snapshot = LocalSnapshot.model_validate(strict_json(raw))
    rows, corrections, report = project_rows(selection, snapshot, snapshot_path.parent)
    blobs, attachment_blocks = add_attachments(selection, rows, corrections, attachments_root)
    report.update({
        "collection": collection, "dryRun": dry_run, "approvalCreated": False, "manifestSha256": None,
        "attachmentSelectionCount": len(selection.attachments), "attachmentBlockedByReason": attachment_blocks,
        "attachmentCandidateCount": sum(kind == "artifact" for kind, _, _ in rows),
        "eligibleByKind": dict(Counter(kind for (kind, _, _), row in rows.items() if row["classification"] == "approved_reviewer")),
        "exportedByKind": dict(Counter(kind for kind, _, _ in rows)), "warnings": [],
    })
    if not rows:
        report["warnings"].append("No authorized evidence was selected. No export was created.")
        return report
    if any(kind == "dataset" for kind, _, _ in rows):
        report["warnings"].append("Dataset membership contains only the explicitly authorized subset, up to 25 rows.")
    if any(kind == "run" and "traceDetail" not in row["body"] for (kind, _, _), row in rows.items()):
        report["warnings"].append("Run details require a separately approved trace attachment. Summary records contain selected metadata and metrics.")
    normalized_selection = selection.model_dump()
    for item in normalized_selection["records"]:
        item["fields"].sort()
    normalized_selection["records"].sort(key=lambda item: (item["kind"], item["project"], item["id"]))
    for item in normalized_selection["attachments"]:
        if not item["previousEventRecordIds"]:
            del item["previousEventRecordIds"]
    normalized_selection["attachments"].sort(key=lambda item: (item["project"], item["id"]))
    files, digest = export_bytes(rows, blobs, corrections, selection, sha256(canonical(normalized_selection)).hexdigest())
    if not dry_run:
        install_export(output, files, digest)
    report["manifestSha256"] = digest
    return report
