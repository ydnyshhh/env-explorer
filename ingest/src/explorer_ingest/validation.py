from collections import Counter
from datetime import datetime
from functools import lru_cache
from hashlib import sha256
from pathlib import Path, PurePosixPath
from typing import Literal
import gzip
import json
import re

from jsonschema import Draft202012Validator, FormatChecker
from pydantic import BaseModel, ConfigDict, Field

from .adapters import ROOT, identity, record_id

MAX_OBJECT = 20_000_000
MAX_METADATA = 10_000_000
DB_CEILING = 350_000_000
STORAGE_CEILING = 700_000_000
ALLOWED = {"txt","csv","json","jsonl","gz","parquet"}
SECRET = re.compile(r"sb_secret_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|authorization\s*:\s*bearer\s+\S+|(?:^|[/'\\])(?:trusted|reviewer_only|hidden_evaluator|split_secret)(?:[/\\]|$)",re.I)
VERSION = "1.0"
HEX = r"^[a-f0-9]{64}$"
CHECKOUT = r"^[a-f0-9]{40}$"
LOGICAL_ID = r"^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$"
SOURCE_KEY = r"^[A-Za-z0-9_:/.-]{1,200}$"
UUID_PATTERN = r"^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$"
LINEAGE_KINDS = {"task", "run", "dataset", "study", "artifact", "event"}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid",strict=True,allow_inf_nan=False)


class Record(Strict):
    kind: Literal["project","environment","study","dataset","graph","task","run","event","artifact"]
    classification: Literal["public_documentation","approved_reviewer"]
    body: dict


class FileDigest(Strict):
    path: str
    bytes: int = Field(gt=0,le=MAX_OBJECT)
    sha256: str = Field(pattern=HEX)


class ManifestFiles(Strict):
    collection: str = Field(pattern=r"^[a-z0-9-]{1,64}$")
    counts: dict[str,int]
    revisions: dict[str,str]
    files: list[FileDigest] = Field(min_length=1,max_length=5001)
    supersedes: dict[str,str] = Field(default_factory=dict)


class Manifest(ManifestFiles):
    schemaVersion: Literal["1.0"]
    adapterVersion: Literal["1.0.0"]


class Correction(Strict):
    kind: Literal["task", "run", "dataset", "study", "artifact", "event"]
    project: str = Field(pattern=r"^[a-z0-9-]{1,64}$")
    id: str = Field(pattern=SOURCE_KEY)
    previousRecordId: str = Field(pattern=UUID_PATTERN)


class ReviewRelease(Strict):
    snapshotId: str = Field(pattern=LOGICAL_ID)
    snapshotSha256: str = Field(pattern=HEX)
    selectionSha256: str = Field(pattern=HEX)
    corrections: list[Correction] = Field(max_length=5000)


class ReviewManifest(ManifestFiles):
    schemaVersion: Literal["1.1"]
    adapterVersion: Literal["1.1.0"]
    reviewRelease: ReviewRelease


class Approval(Strict):
    schemaVersion: Literal["1.0"]
    manifestSha256: str = Field(pattern=HEX)
    collection: str = Field(pattern=r"^[a-z0-9-]{1,64}$")
    decision: Literal["approved"]
    approvedAt: str


def canonical(value:object) -> bytes:
    return (json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n").encode()


def strict_json(data:bytes):
    def pairs(items):
        out={}
        for key,value in items:
            if key in out:
                raise ValueError("Duplicate JSON key")
            out[key]=value
        return out
    def reject(_):
        raise ValueError("Non-finite JSON value")
    return json.loads(data,object_pairs_hook=pairs,parse_constant=reject)


def confined(root:Path, name:str) -> Path:
    logical=PurePosixPath(name)
    if not logical.parts or "\\" in name or "\0" in name or logical.is_absolute() or logical.as_posix()!=name or any(
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*",p) or p.endswith(".") or
        re.fullmatch(r"(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?",p,re.I)
        for p in logical.parts
    ):
        raise ValueError("Unsafe export path")
    path=root
    for part in logical.parts:
        path=path/part
        if path.is_symlink() or path.is_junction():
            raise ValueError("Symlinks and junctions are unavailable in exports")
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError("Path escapes export root")
    return path


def bounded(path:Path, limit:int=MAX_OBJECT) -> bytes:
    if path.is_symlink() or path.is_junction() or not path.is_file() or path.stat().st_size>limit:
        raise ValueError(f"Unavailable or oversized file: {path.name}")
    with path.open("rb") as fp:
        data=fp.read(limit+1)
    if len(data)>limit:
        raise ValueError("File exceeds allowed size")
    return data


@lru_cache
def record_validators(review: bool = False) -> dict:
    root = ROOT/"packages/contracts"
    schema = strict_json((root/"v1/record.schema.json").read_bytes())
    if review:
        lineage = strict_json((root/"v1.1/lineage.schema.json").read_bytes())
        for variant in schema["oneOf"]:
            kind = variant["properties"]["kind"]["const"]
            properties = variant["properties"]["body"]["properties"]
            if kind in LINEAGE_KINDS:
                properties["lineage"] = lineage
            if kind == "task":
                properties["workspaceDemo"] = strict_json((root/"v1.1/workspace-demo.schema.json").read_bytes())
            elif kind == "run":
                properties["traceDetail"] = strict_json((root/"v1.1/trace-manifest.schema.json").read_bytes())
            elif kind == "artifact":
                properties["traceRun"] = properties["id"]
    return {item["properties"]["kind"]["const"]:Draft202012Validator(item,format_checker=FormatChecker())
            for item in schema["oneOf"]}


def scan(value) -> None:
    if isinstance(value,str) and SECRET.search(value):
        raise ValueError("Projection contains sensitive-looking content")
    if isinstance(value,dict):
        for k,v in value.items():
            scan(k)
            scan(v)
    if isinstance(value,list):
        for v in value:
            scan(v)


def parse_record(value, *, review: bool = False) -> Record:
    row=Record.model_validate(value)
    if row.kind == "study" and row.body.get("evidence") == "Local evidence":
        raise ValueError("Local research snapshots are ineligible for publication")
    error=next(record_validators(review)[row.kind].iter_errors(value),None)
    if error is not None:
        field=".".join(map(str,error.absolute_path))
        raise ValueError(f"Invalid {row.kind} record field: {field or '<root>'}")
    body=row.body
    if row.kind in {"task","run","event","artifact"} and row.classification!="approved_reviewer":
        raise ValueError("Task, run, event and artifact records require reviewer approval")
    if body.get("project")=="offsec-gym":
        if row.kind in {"task","artifact"}:
            raise ValueError("OffSecGym supports descriptive projections only")
        if row.kind=="event" and (body["category"],body["summary"]) not in {
            ("setup","Synthetic evaluation initialized."),("assessment","Assessment phase recorded."),
            ("validation","Independent validation completed."),("termination","Evaluation ended."),
        }:
            raise ValueError("OffSecGym events require allowlisted abstract milestones")
    if row.classification=="approved_reviewer":
        scan(body)
    refs=[body["source"]]+([body["original"]] if row.kind=="graph" else [])
    for ref in refs:
        if ref.get("end",ref["start"])<ref["start"]:
            raise ValueError("Invalid source line range")
        if any(part in {".",".."} for part in PurePosixPath(ref["path"]).parts) or ref["path"].endswith("/"):
            raise ValueError("Invalid source path")
    if row.kind=="graph":
        nodes={n["id"] for n in body["nodes"]}
        edges={(e["from"],e["to"]) for e in body["edges"]}
        if len(nodes)!=len(body["nodes"]) or len(edges)!=len(body["edges"]) or any(
            a not in nodes or b not in nodes for a,b in edges
        ) or any(not set(step["nodes"])<=nodes for step in body["steps"]):
            raise ValueError("Invalid graph references")
    for m in body.get("metrics",[]):
        v,n,d=m["value"],m["numerator"],m["denominator"]
        if (m["unit"]=="fraction" and v is not None and not 0<=v<=1) or (d==0 and v is not None) or (n is not None and (d is None or n>d)):
            raise ValueError("Invalid metric denominator or value")
    for preview in body.get("previews",[]):
        confined(Path.cwd(),preview["path"])
        if len(preview["text"].encode())>preview["bytes"]:
            raise ValueError("Preview exceeds its declared bytes")
    if review and "workspaceDemo" in body and (not body.get("previews") or not eligible_workspace_demo(body)):
        raise ValueError("Workspace demonstration receipt does not match the approved task source")
    if review and body.get("previews"):
        if body.get("project") != "synthetic-workspace-gym" or (
            body.get("split") not in WORKSPACE_PREVIEW_SPLITS and not eligible_workspace_demo(body)
        ):
            raise ValueError("Workspace previews require a known non-held-out split or verified workspace demonstration")
        if len({preview["path"].casefold() for preview in body["previews"]}) != len(body["previews"]):
            raise ValueError("Workspace preview paths must be unique")
        for preview in body["previews"]:
            check_workspace_preview(preview)
    if any(window["lastTick"] < window["firstTick"] for window in body.get("policyWindows", [])):
        raise ValueError("Invalid policy version window")
    return row


def assert_closure(records:list[Record], collection:str) -> dict[str,str]:
    refs={identity(r.kind,r.body):r for r in records}
    if len(refs)!=len(records):
        raise ValueError("Duplicate source identity")
    revisions={r.body["slug"]:r.body["sha"] for r in records if r.kind=="project"}
    positions=set()
    for r in records:
        kind,slug,_=identity(r.kind,r.body)
        b=r.body
        if slug not in revisions:
            raise ValueError(f"Missing project parent for {kind}")
        links=[]
        if kind=="task":
            links.append(("environment",b["environment"]))
        elif kind=="run":
            links.append(("study",b["study"]))
            if b["task"] is not None:
                links.append(("task",b["task"]))
            if "traceDetail" in b:
                links.append(("artifact",b["traceDetail"]["artifactId"]))
        elif kind=="event":
            links.append(("run",b["run"]))
            pos=(slug,b["run"],b["sequence"])
            if pos in positions:
                raise ValueError("Duplicate event sequence")
            positions.add(pos)
        links.extend(("artifact",a) for a in b.get("artifactIds",[]))
        links.extend(("task",a) for a in b.get("taskIds",[]))
        if any((k,slug,i) not in refs for k,i in links):
            raise ValueError(f"Missing typed reference for {kind}")
        if kind=="artifact":
            if slug=="offsec-gym":
                raise ValueError("OffSecGym file projections are excluded")
            source_scope = slug + "/" + revisions[slug]
            if "traceRun" in b:
                source_scope += "/trace/" + b["traceRun"]
            scope=sha256(source_scope.encode()).hexdigest()
            expected=f"approved/{collection}/{scope}/{b['sha256']}.{b['format']}"
            if b["objectPath"]!=expected:
                raise ValueError("Object key lacks the expected collection, revision or digest scope")
            ordinary_owners = any(b["id"] in row.body.get("artifactIds",[]) for row in records if row.body.get("project")==slug)
            if "traceRun" in b:
                owner = refs.get(("run", slug, b["traceRun"]))
                if ordinary_owners or not owner or owner.body.get("traceDetail", {}).get("artifactId") != b["id"]:
                    raise ValueError("Trace artifact requires its exact run owner")
            elif not ordinary_owners:
                raise ValueError("Artifact has no owning record")
    return revisions


def check_blob(data:bytes, fmt:str):
    if fmt not in ALLOWED:
        raise ValueError("Unsupported blob format")
    if fmt=="parquet":
        if data[:4]!=b"PAR1" or data[-4:]!=b"PAR1":
            raise ValueError("Invalid Parquet file markers")
        return
    if fmt=="gz":
        from io import BytesIO
        with gzip.GzipFile(fileobj=BytesIO(data)) as file:
            data=file.read(MAX_OBJECT+1)
        if len(data)>MAX_OBJECT:
            raise ValueError("Compressed payload exceeds the decompression limit")
    decoded=data.decode("utf-8")
    if "\x00" in decoded or re.search(r"<(?:!doctype|html|svg|script)\b",decoded,re.I):
        raise ValueError("Executable or active document format unavailable")
    scan(decoded)


WORKSPACE_PREVIEW_SPLITS = {"train", "validation", "test", "showcase", "development"}
PRIVATE_PREVIEW_PATH = re.compile(
    r"(?:^|[/_.-])(?:hidden|private|trusted|reviewer|reference|answers?|solutions?|"
    r"expected|golden?|oracle|graders?|evaluators?|secrets?|held[-_]?out)(?=$|[/_.-])", re.I,
)


@lru_cache
def swg_smoke_source():
    return strict_json((ROOT/"packages/contracts/v1.1/swg-smoke-source.json").read_bytes())


def eligible_workspace_demo(body):
    proof = body.get("workspaceDemo")
    lineage = body.get("lineage")
    if not isinstance(proof, dict) or not isinstance(lineage, dict):
        return False
    source = swg_smoke_source()
    return (
        body.get("project") == "synthetic-workspace-gym"
        and body.get("id") == source["taskId"]
        and body.get("environment") == source["environment"]
        and body.get("family") == source["family"]
        and body.get("seed") == source["seed"]
        and body.get("difficulty") == str(source["difficulty"])
        and body.get("split") is None
        and lineage.get("sourceCheckout") == source["checkout"]
        and proof == dict(schemaVersion="1.0", manifestSha256=lineage.get("artifactSha256"),
                          policySha256=source["policySha256"])
    )


def check_workspace_preview(preview):
    if (set(preview) != {"path", "text", "bytes"} or not isinstance(preview["path"], str)
            or not isinstance(preview["text"], str) or type(preview["bytes"]) is not int):
        raise ValueError("Invalid workspace preview")
    path = PurePosixPath(preview["path"])
    confined(Path.cwd(), preview["path"])
    if path.suffix.lower() not in {".csv", ".json", ".md", ".txt"} or PRIVATE_PREVIEW_PATH.search(path.as_posix()):
        raise ValueError("Workspace preview path is outside the visible text projection")
    data = preview["text"].encode("utf-8")
    if len(data) > min(32_000, preview["bytes"]) or not 0 <= preview["bytes"] <= 200_000:
        raise ValueError("Workspace preview exceeds its byte bounds")
    check_blob(data, "txt")


def validate(folder:Path):
    manifest_bytes=bounded(confined(folder,"manifest.json"),MAX_METADATA)
    return validate_payload(manifest_bytes, lambda name: bounded(confined(folder,name)))


def validate_payload(manifest_bytes: bytes, read_file):
    raw = strict_json(manifest_bytes)
    review = isinstance(raw, dict) and raw.get("schemaVersion") == "1.1"
    manifest = (ReviewManifest if review else Manifest).model_validate(raw)
    if len({f.path for f in manifest.files})!=len(manifest.files):
        raise ValueError("Manifest lists duplicate files")
    metadata=next((f for f in manifest.files if f.path=="records.jsonl"),None)
    if metadata is None or metadata.bytes>MAX_METADATA:
        raise ValueError("Records file missing or oversized")
    files={f.path:f for f in manifest.files}
    records=[]
    for f in manifest.files:
        data=read_file(f.path)
        if len(data)!=f.bytes or sha256(data).hexdigest()!=f.sha256:
            raise ValueError(f"File digest or length changed: {f.path}")
        if f.path=="records.jsonl":
            records=[parse_record(strict_json(line), review=review) for line in data.splitlines()]
        else:
            if not re.fullmatch(r"blobs/[a-f0-9]{64}\.(txt|csv|json|jsonl|gz|parquet)",f.path) or f.path.split("/")[1].split(".")[0]!=f.sha256:
                raise ValueError("Unexpected or incorrectly addressed blob path")
            check_blob(data,f.path.rsplit(".",1)[1])
    if not records or len(records)>5000 or Counter(r.kind for r in records)!=manifest.counts:
        raise ValueError("Manifest record counts differ from exact records")
    if assert_closure(records,manifest.collection)!=manifest.revisions:
        raise ValueError("Manifest source revisions differ from exact records")
    if review:
        validate_release(manifest, records)
        from .trace_details import assert_review_traces
        assert_review_traces(records, read_file)
    for project,old in manifest.supersedes.items():
        if not re.fullmatch(r"[a-f0-9]{40}",old) or project not in manifest.revisions or old==manifest.revisions[project]:
            raise ValueError("Supersession requires a distinct prior source revision for a manifest project")
    wanted={"records.jsonl",*(f"blobs/{r.body['sha256']}.{r.body['format']}" for r in records if r.kind=="artifact")}
    if set(files)!=wanted:
        raise ValueError("Blob set differs from declared artifact references")
    for r in records:
        if r.kind=="artifact" and files[f"blobs/{r.body['sha256']}.{r.body['format']}"].bytes!=r.body["bytes"]:
            raise ValueError("Artifact byte count differs from blob")
    from .reviewer_kits import assert_kits
    assert_kits(records, read_file)
    if any(r.kind == "artifact" and r.body["id"].startswith("review-qa-v1-") for r in records):
        from .quality import assert_review_qa
        assert_review_qa(records, read_file)
    return manifest,records,sha256(manifest_bytes).hexdigest()


def validate_release(manifest: ReviewManifest, records: list[Record]):
    release = manifest.reviewRelease
    if manifest.supersedes:
        raise ValueError("Review releases use explicit record corrections")
    eligible = {}
    artifacts = {}
    for record in records:
        lineage = record.body.get("lineage")
        if record.classification == "public_documentation":
            if lineage is not None:
                raise ValueError("Public documentation cannot carry review lineage")
            continue
        if (record.kind not in LINEAGE_KINDS or record.body.get("project") == "offsec-gym" or not lineage or
                lineage["snapshotId"] != release.snapshotId or lineage["snapshotSha256"] != release.snapshotSha256):
            raise ValueError("Reviewer record does not match release lineage")
        if record.kind == "artifact" and lineage["artifactSha256"] != record.body["sha256"]:
            raise ValueError("Attachment lineage digest differs from the approved bytes")
        artifact = (record.body["project"], lineage["artifactId"])
        provenance = (lineage["artifactSha256"], lineage["sourceCheckout"])
        if artifacts.setdefault(artifact, provenance) != provenance:
            raise ValueError("Logical source artifact has conflicting provenance")
        eligible[identity(record.kind, record.body)] = record
    if not eligible:
        raise ValueError("Review release has no authorized evidence")
    seen = set()
    prior_ids = set()
    for correction in release.corrections:
        key = (correction.kind, correction.project, correction.id)
        record = eligible.get(key)
        if record is None or key in seen or correction.previousRecordId in prior_ids:
            raise ValueError("Correction requires unique prior and replacement records")
        if correction.previousRecordId == record_id(record.kind, record.body, manifest.revisions[correction.project], manifest.collection):
            raise ValueError("Correction must have a distinct immutable record identity")
        seen.add(key)
        prior_ids.add(correction.previousRecordId)


def require_approval(folder:Path,digest:str,collection:str):
    approval=Approval.model_validate(strict_json(bounded(confined(folder,"approval.json"),10_000)))
    when=datetime.fromisoformat(approval.approvedAt)
    if approval.manifestSha256!=digest or approval.collection!=collection or when.tzinfo is None:
        raise ValueError("Approval digest, collection or timestamp is invalid")
    return approval


def quota(manifest:Manifest,records:list[Record],db_used:int,storage_used:int):
    if min(db_used,storage_used)<0:
        raise ValueError("Existing usage cannot be negative")
    db_est=next(f.bytes for f in manifest.files if f.path=="records.jsonl")*3+len(records)*1024
    objects={r.body["objectPath"]:r.body["bytes"] for r in records if r.kind=="artifact"}
    storage=sum(objects.values())
    if db_used+db_est>DB_CEILING or storage_used+storage>STORAGE_CEILING:
        raise ValueError("Publication would exceed an initial hard ceiling")
    return {"recordCount":len(records),"objectCount":len(objects),"incrementalDatabaseEstimateBytes":db_est,
            "incrementalStorageUpperBoundBytes":storage,"existingDatabaseBytes":db_used,"existingStorageBytes":storage_used}
