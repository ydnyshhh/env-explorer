"""Prepare and verify bounded evidence packages using ordinary review attachments."""

from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from stat import S_IFREG, S_IFMT
from tempfile import TemporaryDirectory
from typing import Annotated, Literal
from zipfile import BadZipFile, ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo
import os
import re

from pydantic import Field, model_validator

from .adapters import identity
from .validation import (
    CHECKOUT, HEX, LOGICAL_ID, PRIVATE_PREVIEW_PATH, SOURCE_KEY, WORKSPACE_PREVIEW_SPLITS,
    Strict, bounded, canonical, check_blob, confined, eligible_workspace_demo, scan, strict_json,
)

INDEX_VERSION = "reviewer-kit/1.0"
INDEX_PREFIX = "review-kit-v1-"
FILE_PREFIX = "review-kit-file-v1-"
MAX_INDEX_BYTES = 256_000
MAX_KIT_BYTES = 10_000_000
MAX_ARCHIVE_BYTES = 11_000_000
MAX_ENTRIES = 40
MAX_DATASET_ARTIFACTS = 50
FORMATS = {"application/json": "json", "application/x-ndjson": "jsonl", "text/csv": "csv", "text/plain": "txt"}
SUFFIXES = {"json": {".json"}, "jsonl": {".jsonl"}, "csv": {".csv"}, "txt": {".txt", ".md"}}
MANIFEST = "manifest.json"
CHECKSUMS = "checksums.sha256"

Digest = Annotated[str, Field(pattern=HEX)]
SourceKey = Annotated[str, Field(pattern=SOURCE_KEY)]
KitId = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9-]{0,63}$")]
KitPath = Annotated[str, Field(min_length=1, max_length=200)]
Text = Annotated[str, Field(min_length=1, max_length=800)]
Project = Literal["policy-shift", "rewardhack-gym", "synthetic-workspace-gym", "agentsafety-gym"]
Owner = Literal["dataset", "task", "run"]
Media = Literal["application/json", "application/x-ndjson", "text/csv", "text/plain"]
Derivation = Literal["readme", "dataset_card", "task_samples", "run_summaries"]


def digest(data):
    return sha256(data).hexdigest()


def check_path(path):
    parts = path.split("/")
    if len(path) > 200 or len(parts) > 6 or any(
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}", part)
        or part.endswith(".")
        or re.fullmatch(r"(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?", part, re.I)
        for part in parts
    ):
        raise ValueError("Unsafe kit member path")
    if PRIVATE_PREVIEW_PATH.search(path):
        raise ValueError("Kit member path contains restricted material")


def check_path_set(paths):
    files = set()
    directories = {}
    for path in paths:
        check_path(path)
        folded = path.casefold()
        if folded in files or folded in directories:
            raise ValueError("Kit includes duplicate, colliding, or conflicting paths")
        files.add(folded)
        parts = path.split("/")
        for length in range(1, len(parts)):
            directory = "/".join(parts[:length])
            key = directory.casefold()
            if key in files or directories.setdefault(key, directory) != directory:
                raise ValueError("Kit includes conflicting directory paths")


def require_unique(items):
    if len(set(items)) != len(items):
        raise ValueError("Kit includes duplicate identities")


class KitAttachment(Strict):
    artifactId: SourceKey
    path: KitPath
    ownerKind: Owner
    ownerId: SourceKey


class KitEntry(KitAttachment):
    bytes: int = Field(gt=0, le=MAX_KIT_BYTES)
    sha256: Digest
    mediaType: Media

    @model_validator(mode="after")
    def check_format(self):
        if Path(self.path).suffix.lower() not in SUFFIXES[FORMATS[self.mediaType]]:
            raise ValueError("Kit member extension differs from its declared media type")
        if self.ownerKind == "run" and (self.mediaType != "application/json" or self.bytes > 2_000_000):
            raise ValueError("Kit run attachments require bounded reviewer trace JSON")
        return self


class KitScope(Strict):
    taskIds: list[SourceKey] = Field(max_length=25)
    runIds: list[SourceKey] = Field(max_length=100)
    evidenceKind: Literal["approved_reviewer"]


class BasisRecord(Strict):
    id: SourceKey
    sha256: Digest


class KitBasis(Strict):
    dataset: Digest
    tasks: list[BasisRecord] = Field(max_length=25)
    runs: list[BasisRecord] = Field(max_length=100)
    studies: list[BasisRecord] = Field(max_length=100)


class KitDescriptor(Strict):
    kitId: KitId
    project: Project
    datasetId: SourceKey
    title: Text
    purpose: Text
    licenseNote: Text
    limitations: list[Text] = Field(min_length=1, max_length=12)


class KitIndex(KitDescriptor):
    schemaVersion: Literal["reviewer-kit/1.0"]
    sourceCheckout: str = Field(pattern=CHECKOUT)
    snapshotId: str = Field(pattern=LOGICAL_ID)
    snapshotSha256: Digest
    scope: KitScope
    basis: KitBasis
    entries: list[KitEntry] = Field(min_length=1, max_length=MAX_ENTRIES)

    @model_validator(mode="after")
    def check_members(self):
        check_path_set([MANIFEST, CHECKSUMS, *(entry.path for entry in self.entries)])
        require_unique([entry.artifactId for entry in self.entries])
        if len(self.entries) > MAX_ENTRIES or sum(entry.bytes for entry in self.entries) > MAX_KIT_BYTES:
            raise ValueError("Kit exceeds its bounded content budget")
        for ids, rows in ((self.scope.taskIds, self.basis.tasks), (self.scope.runIds, self.basis.runs)):
            require_unique(ids)
            if sorted(ids) != sorted(row.id for row in rows):
                raise ValueError("Kit basis differs from the declared scope")
        require_unique([row.id for row in self.basis.studies])
        scopes = {"dataset": {self.datasetId}, "task": set(self.scope.taskIds), "run": set(self.scope.runIds)}
        if any(entry.ownerId not in scopes[entry.ownerKind] or entry.artifactId.startswith(INDEX_PREFIX)
               for entry in self.entries):
            raise ValueError("Kit member owner is outside its declared scope")
        return self


class WorkspaceFile(Strict):
    taskId: SourceKey
    path: KitPath


class KitSelection(KitDescriptor):
    schemaVersion: Literal["reviewer-kit-selection/1.0"]
    candidateSha256: Digest
    taskIds: list[SourceKey] = Field(max_length=25)
    runIds: list[SourceKey] = Field(max_length=100)
    artifacts: list[KitAttachment] = Field(max_length=MAX_ENTRIES)
    derive: list[Derivation] = Field(max_length=4)
    workspaceFiles: list[WorkspaceFile] = Field(max_length=MAX_ENTRIES)


def parse_index(raw):
    if len(raw) > MAX_INDEX_BYTES:
        raise ValueError("Kit index exceeds the byte limit")
    obj = strict_json(raw)
    scan(obj)
    return KitIndex.model_validate(obj)


def snapshot_of(record):
    lineage = record.body.get("lineage") or {}
    return tuple(lineage.get(field) for field in ("sourceCheckout", "snapshotId", "snapshotSha256"))


def is_approved(record):
    return record is not None and record.classification == "approved_reviewer" and all(snapshot_of(record))


def scoped_records(records, project, dataset_id, task_ids, run_ids):
    from .review import PENDING_POLICY_RELEASE

    require_unique(task_ids)
    require_unique(run_ids)
    if project == "policy-shift" and ("dataset", dataset_id) in PENDING_POLICY_RELEASE:
        raise ValueError("Dataset source release is pending")
    dataset = records.get(("dataset", project, dataset_id))
    if not is_approved(dataset) or not set(task_ids) <= set(dataset.body.get("taskIds", [])):
        raise ValueError("Kit scope requires an authorized dataset and exact selected members")
    tasks = [records.get(("task", project, key)) for key in sorted(task_ids)]
    if any(not is_approved(task) or task.body.get("split") == "heldout" or task.body.get("qa") == "pending" for task in tasks):
        raise ValueError("Kit requires eligible authorized task records")
    runs = [records.get(("run", project, key)) for key in sorted(run_ids)]
    if any(not is_approved(run) or run.body.get("task") not in task_ids for run in runs):
        raise ValueError("Selected run requires an exact authorized task in the kit")
    study_ids = sorted({run.body["study"] for run in runs})
    if project == "policy-shift" and any(("study", key) in PENDING_POLICY_RELEASE for key in study_ids):
        raise ValueError("Selected run depends on a study with a pending source release")
    studies = [records.get(("study", project, key)) for key in study_ids]
    if any(study is None or study.classification not in {"approved_reviewer", "public_documentation"} for study in studies):
        raise ValueError("Selected run requires an authorized study")
    _, snapshot_id, snapshot_digest = snapshot_of(dataset)
    if any(snapshot_of(record)[1:] != (snapshot_id, snapshot_digest) for record in [*tasks, *runs, *(study for study in studies if study.classification == "approved_reviewer")]):
        raise ValueError("Kit scope cannot span review snapshots")
    return dataset, tasks, runs, studies


def exact_basis(dataset, tasks, runs, studies):
    def digests(rows):
        return [dict(id=row.body["id"], sha256=digest(canonical(row.body))) for row in rows]

    # The second pass attaches the index and derived files to this dataset.
    stable_dataset = {key: value for key, value in dataset.body.items() if key != "artifactIds"}
    return KitBasis(dataset=digest(canonical(stable_dataset)), tasks=digests(tasks), runs=digests(runs), studies=digests(studies))


def owners_by_artifact(records):
    owners = defaultdict(set)
    for (kind, project, key), record in records.items():
        if kind in {"task", "dataset"}:
            for identifier in record.body.get("artifactIds", []):
                owners[(project, identifier)].add((kind, key))
        if kind == "run" and "traceDetail" in record.body:
            owners[(project, record.body["traceDetail"]["artifactId"])].add((kind, key))
    return owners


def get_owned_artifact(records, owners, project, entry):
    artifact = records.get(("artifact", project, entry.artifactId))
    owner = records.get((entry.ownerKind, project, entry.ownerId))
    if (not is_approved(artifact) or not is_approved(owner)
            or owners.get((project, entry.artifactId)) != {(entry.ownerKind, entry.ownerId)}
            or artifact.body.get("traceRun") != (entry.ownerId if entry.ownerKind == "run" else None)
            or snapshot_of(artifact) != snapshot_of(owner)):
        raise ValueError("Kit member requires its exact authorized owner")
    return artifact


def assert_kits(records, read_file):
    indexes = [r for r in records if r.kind == "artifact" and r.body["id"].startswith(INDEX_PREFIX)]
    derived = {(r.body["project"], r.body["id"]) for r in records
               if r.kind == "artifact" and r.body["id"].startswith(FILE_PREFIX)}
    if not indexes and not derived:
        return
    lookup = {identity(r.kind, r.body): r for r in records}
    owners = owners_by_artifact(lookup)
    requested = set()
    for index_artifact in indexes:
        index = validate_index_artifact(lookup, owners, index_artifact, read_file)
        requested.update((index.project, entry.artifactId) for entry in index.entries if entry.artifactId.startswith(FILE_PREFIX))
    if derived != requested:
        raise ValueError("Derived kit members require their exact authorized index")


def validate_index_artifact(records, owners, index_artifact, read_file):
    body = index_artifact.body
    project, identifier = body["project"], body["id"]
    if not is_approved(index_artifact) or body["format"] != "json" or body["bytes"] > MAX_INDEX_BYTES:
        raise ValueError("Kit index requires bounded authorized dataset JSON")
    raw = read_file(f"blobs/{body['sha256']}.json")
    if len(raw) != body["bytes"] or digest(raw) != body["sha256"]:
        raise ValueError("Kit index differs from its authorized digest or length")
    index = parse_index(raw)
    if index.project != project or identifier != INDEX_PREFIX + index.kitId:
        raise ValueError("Kit index identity differs from its authorized record")
    get_owned_artifact(records, owners, project, KitAttachment(
        artifactId=identifier, ownerKind="dataset", ownerId=index.datasetId, path=MANIFEST))
    dataset, tasks, runs, studies = scoped_records(records, project, index.datasetId, index.scope.taskIds, index.scope.runIds)
    if (snapshot_of(dataset) != (index.sourceCheckout, index.snapshotId, index.snapshotSha256)
            or index.basis != exact_basis(dataset, tasks, runs, studies)):
        raise ValueError("Kit basis no longer matches the exact reviewed records")
    for entry in index.entries:
        artifact = get_owned_artifact(records, owners, project, entry)
        if (artifact.body["sha256"], artifact.body["bytes"], artifact.body["format"]) != (
            entry.sha256, entry.bytes, FORMATS[entry.mediaType]
        ):
            raise ValueError("Kit member digest, size, or format differs from its authorized record")
        if entry.artifactId.startswith(FILE_PREFIX):
            expected = derived_file(index, entry.path, dataset, tasks, runs)
            if (entry.ownerKind != "dataset" or entry.artifactId != derived_id(index.kitId, entry.path)
                    or expected is None or digest(expected) != entry.sha256):
                raise ValueError("Derived kit member differs from the exact selected records")
    return index


DOCUMENT_PATHS = {"readme": "README.md", "dataset_card": "dataset-card.md",
                  "task_samples": "tasks/samples.jsonl", "run_summaries": "runs/run-summaries.jsonl"}


def derived_id(kit_id, path):
    return FILE_PREFIX + kit_id + "-" + digest(path.encode())[:24]


def workspace_path(task_id, path):
    key = task_id if re.fullmatch(r"[A-Za-z0-9-]{1,48}", task_id) else "task-" + digest(task_id.encode())[:32]
    return f"tasks/visible-workspaces/{key}/{path}"


def workspace_bytes(task, path):
    if (task.body["project"] != "synthetic-workspace-gym"
            or (task.body.get("split") not in WORKSPACE_PREVIEW_SPLITS and not eligible_workspace_demo(task.body))):
        raise ValueError("Workspace file requires an eligible approved visible task")
    matches = [item for item in task.body["previews"] if item["path"] == path]
    if len(matches) != 1:
        raise ValueError("Workspace file is unavailable in the approved projection")
    item = matches[0]
    raw = item["text"].encode()
    if not raw or len(raw) != item["bytes"]:
        raise ValueError("Workspace file is a truncated or empty preview")
    return raw


def derived_file(index, path, dataset, tasks, runs):
    if path == DOCUMENT_PATHS["readme"]:
        lines = [f"# {index.title}", "", index.purpose, "", f"Project {index.project}",
                 f"Dataset {index.datasetId}", f"Source checkout {index.sourceCheckout}",
                 f"Snapshot {index.snapshotId} ({index.snapshotSha256})", "", f"Use terms {index.licenseNote}",
                 f"Selected tasks {len(tasks)}", f"Selected run records {len(runs)}", "Evidence type approved reviewer projection",
                 "This evidence package supports inspection. Open the reproduction guides in Environment Explorer to see what is available.",
                 "", "## Limitations", "", *(f"- {text}" for text in index.limitations)]
        return ("\n".join(lines) + "\n").encode()
    if path == DOCUMENT_PATHS["dataset_card"]:
        body = dataset.body
        lines = [f"# {body['title']}", "", f"Documented population {body['population']}",
                 f"Qualification {body['qualification']}", f"Authorized dataset members {len(body.get('taskIds', []))}",
                 f"Selected in this kit {len(tasks)}", f"Source checkout {index.sourceCheckout}",
                 f"Use terms {index.licenseNote}", "", "## Limitations", "", *(f"- {text}" for text in index.limitations)]
        return ("\n".join(lines) + "\n").encode()
    if path in (DOCUMENT_PATHS["task_samples"], DOCUMENT_PATHS["run_summaries"]):
        rows = tasks if path == DOCUMENT_PATHS["task_samples"] else runs
        return b"".join(canonical({key: value for key, value in row.body.items()
                                  if key not in {"artifactIds", "previews", "traceDetail"}}) for row in rows)
    for task in tasks:
        for preview in task.body["previews"]:
            if workspace_path(task.body["id"], preview["path"]) == path:
                return workspace_bytes(task, preview["path"])
    return None


def media_for_path(path):
    for media, fmt in FORMATS.items():
        if Path(path).suffix.lower() in SUFFIXES[fmt]:
            return media
    raise ValueError("Unsupported kit member extension")


def attachment_request(project, dataset, identifier, title, path, data, fmt):
    # This object deliberately omits the required redistribution authorization.
    return dict(project=project, id=identifier, ownerKind="dataset", ownerId=dataset,
                classification="approved_reviewer", artifactId=identifier, title=title, format=fmt,
                file=dict(path=path, bytes=len(data), sha256=digest(data)))


def prepare_kit(candidate, selection_path, out, *, dry_run=False):
    from .validation import validate

    selection = KitSelection.model_validate(strict_json(bounded(selection_path, MAX_INDEX_BYTES)))
    scan(selection.model_dump())
    release, rows, candidate_digest = validate(candidate)
    if release.schemaVersion != "1.1" or candidate_digest != selection.candidateSha256:
        raise ValueError("Kit preparation requires the exact explicitly selected review candidate")
    if out.exists() or out.is_symlink() or out.is_junction():
        raise ValueError("Kit preparation requires a fresh output directory")
    by_identity = {identity(r.kind, r.body): r for r in rows}
    dataset, tasks, runs, studies = scoped_records(by_identity, selection.project, selection.datasetId,
                                                  selection.taskIds, selection.runIds)
    index_id = INDEX_PREFIX + selection.kitId
    if ("artifact", selection.project, index_id) in by_identity:
        raise ValueError("Kit index already exists in the basis candidate")
    source_checkout, snapshot_id, snapshot_digest = snapshot_of(dataset)
    metadata = dict(schemaVersion=INDEX_VERSION, kitId=selection.kitId, project=selection.project,
                    datasetId=selection.datasetId, title=selection.title, purpose=selection.purpose,
                    licenseNote=selection.licenseNote, limitations=selection.limitations,
                    sourceCheckout=source_checkout, snapshotId=snapshot_id, snapshotSha256=snapshot_digest,
                    scope=KitScope(taskIds=sorted(selection.taskIds), runIds=sorted(selection.runIds), evidenceKind="approved_reviewer"),
                    basis=exact_basis(dataset, tasks, runs, studies))
    # Derivation reads only descriptive metadata from this separately validated context.
    context = KitIndex.model_construct(**metadata, entries=[])
    owners = owners_by_artifact(by_identity)
    entries, files, requests = [], {}, []
    scopes = {"dataset": {selection.datasetId}, "task": set(selection.taskIds), "run": set(selection.runIds)}
    for selected in selection.artifacts:
        if selected.ownerId not in scopes[selected.ownerKind] or selected.artifactId.startswith((INDEX_PREFIX, FILE_PREFIX)):
            raise ValueError("Selected kit attachment is outside the explicit scope")
        artifact = get_owned_artifact(by_identity, owners, selection.project, selected)
        entries.append(KitEntry(**selected.model_dump(), bytes=artifact.body["bytes"], sha256=artifact.body["sha256"],
                                mediaType=media_for_path(selected.path)))
        if FORMATS[entries[-1].mediaType] != artifact.body["format"]:
            raise ValueError("Selected file path does not match the approved artifact format")

    require_unique(selection.derive)
    by_task = {row.body["id"]: row for row in tasks}
    derived_paths = [DOCUMENT_PATHS[kind] for kind in selection.derive]
    for item in selection.workspaceFiles:
        if item.taskId not in by_task:
            raise ValueError("Workspace file is outside the explicit task scope")
        check_path(item.path)
        workspace_bytes(by_task[item.taskId], item.path)
        derived_paths.append(workspace_path(item.taskId, item.path))
    if len(entries) + len(derived_paths) > MAX_ENTRIES:
        raise ValueError("Kit exceeds its content entry limit")
    if len(dataset.body.get("artifactIds", [])) + len(derived_paths) + 1 > MAX_DATASET_ARTIFACTS:
        raise ValueError("Kit additions exceed the existing dataset attachment limit")
    check_path_set([MANIFEST, CHECKSUMS, *(entry.path for entry in entries), *derived_paths])
    for path in derived_paths:
        data = derived_file(context, path, dataset, tasks, runs)
        if not data:
            raise ValueError("Requested derived kit member has no approved content")
        identifier = derived_id(selection.kitId, path)
        media_type = media_for_path(path)
        fmt = FORMATS[media_type]
        check_blob(data, fmt)
        path_on_disk = f"files/{identifier}.{fmt}"
        entries.append(KitEntry(artifactId=identifier, path=path, ownerKind="dataset", ownerId=selection.datasetId,
                                bytes=len(data), sha256=digest(data), mediaType=media_type))
        files[path_on_disk] = data
        requests.append(attachment_request(selection.project, selection.datasetId, identifier, path, path_on_disk, data, fmt))
    index = KitIndex(**metadata, entries=sorted(entries, key=lambda item: item.path))
    manifest_bytes = canonical(index.model_dump())
    parse_index(manifest_bytes)
    files[MANIFEST] = manifest_bytes
    requests.append(attachment_request(selection.project, selection.datasetId, index_id, selection.title, MANIFEST, manifest_bytes, "json"))
    if not dry_run:
        out.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(prefix=".prepare-kit-", dir=out.parent) as temporary:
            staging = Path(temporary) / "kit"
            for path, data in files.items():
                target = confined(staging, path)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            staging.rename(out)
    selected_ids = {entry.artifactId for entry in index.entries}
    omitted = sorted(identifier for (project, identifier), references in owners.items()
                     if project == selection.project and identifier not in selected_ids
                     and not identifier.startswith((INDEX_PREFIX, FILE_PREFIX)) and len(references) == 1
                     and all(owner in scopes[kind] for kind, owner in references))
    return dict(dryRun=dry_run, approvalCreated=False, candidateSha256=candidate_digest,
                kitManifestSha256=digest(manifest_bytes), artifactCount=len(entries),
                uncompressedContentBytes=sum(entry.bytes for entry in entries), attachmentRequests=requests,
                generatedAttachmentBytes=sum(request["file"]["bytes"] for request in requests),
                entries=[entry.model_dump() for entry in index.entries], omittedEligibleArtifactIds=omitted,
                reusedArtifactCount=len(selection.artifacts), taskCount=len(tasks), runCount=len(runs),
                note="Only explicitly selected members are included. Review and authorize each generated attachment separately.")


def checksums(members):
    return "".join(f"{digest(data)}  {path}\n" for path, data in sorted(members.items())).encode("ascii")


def summary(index, manifest_bytes):
    return dict(kitId=index.kitId, manifestSha256=digest(manifest_bytes), files=len(index.entries),
                uncompressedContentBytes=sum(entry.bytes for entry in index.entries))


def pack_kit(export, project, kit_id, out):
    from .validation import validate

    _, rows, _ = validate(export)
    records = {identity(r.kind, r.body): r for r in rows}
    artifact = records.get(("artifact", project, INDEX_PREFIX + kit_id))
    if artifact is None:
        raise ValueError("Kit index is unavailable in the final review candidate")
    read_blob = lambda path: bounded(confined(export, path))
    index = validate_index_artifact(records, owners_by_artifact(records), artifact, read_blob)
    manifest_bytes = read_blob(f"blobs/{artifact.body['sha256']}.json")
    members = {MANIFEST: manifest_bytes}
    for entry in index.entries:
        members[entry.path] = read_blob(f"blobs/{entry.sha256}.{FORMATS[entry.mediaType]}")
    members[CHECKSUMS] = checksums(members)
    if out.suffix != ".zip" or out.exists() or out.is_symlink() or out.is_junction():
        raise ValueError("Choose a fresh ZIP file for the reviewed kit")
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".pack-kit-", dir=out.parent) as directory:
        staged = Path(directory) / "kit.zip"
        with ZipFile(staged, "x", compression=ZIP_STORED, allowZip64=False) as archive:
            for path, data in sorted(members.items()):
                info = ZipInfo(path, (1980, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = (S_IFREG | 0o644) << 16
                archive.writestr(info, data)
        result = verify_kit(staged, digest(manifest_bytes))
        with out.open("xb") as file:
            file.write(bounded(staged, MAX_ARCHIVE_BYTES))
    return result


def verify_members(paths, read, expected_manifest=None):
    check_path_set(paths)
    if len(paths) > MAX_ENTRIES + 2 or not {MANIFEST, CHECKSUMS} <= set(paths):
        raise ValueError("Missing kit metadata or excessive archive entries")
    manifest_bytes = read(MANIFEST, MAX_INDEX_BYTES)
    if expected_manifest is not None and digest(manifest_bytes) != expected_manifest:
        raise ValueError("Kit manifest differs from the expected authenticated digest")
    index = parse_index(manifest_bytes)
    if set(paths) != {MANIFEST, CHECKSUMS, *(item.path for item in index.entries)}:
        raise ValueError("Kit contents differ from the manifest member list")
    expected = {MANIFEST: digest(manifest_bytes)}
    for item in index.entries:
        data = read(item.path, item.bytes)
        if len(data) != item.bytes or digest(data) != item.sha256:
            raise ValueError("Kit member bytes differ from the manifest")
        check_blob(data, FORMATS[item.mediaType])
        expected[item.path] = item.sha256
    lines = "".join(f"{checksum}  {path}\n" for path, checksum in sorted(expected.items())).encode("ascii")
    if read(CHECKSUMS, len(lines)) != lines:
        raise ValueError("Kit checksum list differs from the exact verified member list")
    return summary(index, manifest_bytes)


def verify_directory(root, expected_manifest):
    paths, directories = [], set()
    for current, dirs, files in os.walk(root):
        for name in [*dirs, *files]:
            member = Path(current) / name
            path = member.relative_to(root).as_posix()
            check_path(path)
            if member.is_symlink() or member.is_junction():
                raise ValueError("Symlinks and junctions are unavailable in kits")
            if name in dirs:
                directories.add(path)
            else:
                paths.append(path)
        if len(paths) > MAX_ENTRIES + 2 or len(directories) > MAX_ENTRIES * 5:
            raise ValueError("Kit directory exceeds its member bounds")
    needed = {"/".join(path.split("/")[:i]) for path in paths for i in range(1, len(path.split("/")))}
    if directories != needed:
        raise ValueError("Kit directory includes undeclared folders")
    return verify_members(paths, lambda path, limit: bounded(confined(root, path), limit), expected_manifest)


def verify_kit(file, expected_manifest=None):
    if expected_manifest is not None and not re.fullmatch(HEX, expected_manifest):
        raise ValueError("Expected kit digest must be lowercase SHA-256")
    if file.is_symlink() or file.is_junction():
        raise ValueError("Kit root cannot be a symlink or junction")
    if file.is_dir():
        return verify_directory(file, expected_manifest)
    if not file.is_file() or file.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("Kit archive is unavailable or exceeds the byte limit")
    try:
        with ZipFile(file) as archive:
            members = archive.infolist()
            if len(members) > MAX_ENTRIES + 2 or sum(info.file_size for info in members) > MAX_KIT_BYTES + MAX_INDEX_BYTES + 16_384:
                raise ValueError("Kit archive exceeds the bounded member budget")
            for info in members:
                mode = S_IFMT(info.external_attr >> 16)
                if (info.orig_filename != info.filename or info.is_dir() or mode not in {0, S_IFREG}
                        or (info.external_attr & 0x10) or info.flag_bits & 1
                        or info.compress_type not in {ZIP_STORED, ZIP_DEFLATED}):
                    raise ValueError("Unsupported or unsafe kit archive member")
            by_name = {info.filename: info for info in members}

            def read(name, limit):
                info = by_name[name]
                if info.file_size > limit:
                    raise ValueError("Kit member exceeds its declared byte count")
                with archive.open(info) as source:
                    data = source.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("Kit member exceeded its byte limit while reading")
                return data

            return verify_members([info.filename for info in members], read, expected_manifest)
    except (BadZipFile, NotImplementedError, RuntimeError) as error:
        raise ValueError("Kit ZIP is invalid or corrupt") from error
