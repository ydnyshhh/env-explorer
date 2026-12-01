from argparse import ArgumentParser
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from subprocess import CalledProcessError
from urllib.error import HTTPError, URLError
from uuid import UUID
import json
import sys
import tomllib

from pydantic import ValidationError

from .adapters import ADAPTERS
from .remote import Remote, publish, request_rows, verify
from .review import prepare_review
from .reviewer_kits import pack_kit, prepare_kit, verify_kit
from .validation import (Approval, MAX_METADATA, bounded, canonical, confined,
                         parse_record, quota, require_approval, strict_json, validate)


def write(root:Path,name:str,data:bytes,mode="xb"):
    path=confined(root,name)
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open(mode) as file:
        file.write(data)


def make_export(source_rows,folder:Path,collection:str,blobs:Path|None=None,supersedes:dict|None=None):
    records=[parse_record(r) for r in source_rows]
    from .validation import assert_closure
    revisions=assert_closure(records,collection)
    data=sorted(source_rows,key=lambda row:(row["kind"],row["body"].get("project",""),
                                            row["body"].get("key",row["body"].get("id",row["body"].get("slug","")))))
    payload={"records.jsonl":b"".join(canonical(row) for row in data)}
    for r in records:
        if r.kind=="artifact":
            f=f"blobs/{r.body['sha256']}.{r.body['format']}"
            if blobs is None:
                raise ValueError("Artifact export requires an explicit blob directory")
            payload[f]=bounded(confined(blobs,f))
    manifest={"schemaVersion":"1.0","adapterVersion":"1.0.0","collection":collection,"revisions":revisions,
              "counts":dict(Counter(r.kind for r in records)),"supersedes":supersedes or {},
              "files":[{"path":p,"bytes":len(raw),"sha256":sha256(raw).hexdigest()} for p,raw in sorted(payload.items())]}
    folder.mkdir(parents=True,exist_ok=False)
    for path,raw in payload.items():
        write(folder,path,raw)
    write(folder,"manifest.json",canonical(manifest))
    _,_,digest=validate(folder)
    return {"manifestSha256":digest,"counts":manifest["counts"],"revisions":revisions}


def argument_parser():
    parser=ArgumentParser(prog="explorer-ingest")
    cmds=parser.add_subparsers(dest="command",required=True)
    p=cmds.add_parser("inventory")
    p.add_argument("--config",type=Path,default=Path("sources.toml"))
    p.add_argument("--out",type=Path)
    p=cmds.add_parser("extract")
    p.add_argument("--project",required=True,choices=ADAPTERS)
    p.add_argument("--source",type=Path,required=True)
    p.add_argument("--projection",type=Path,help="Explicit reviewer-safe JSONL in the versioned record contract.")
    p.add_argument("--blobs",type=Path,help="Root containing content-addressed blobs/ entries.")
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--collection",default="arim-labs")
    p.add_argument("--supersede-revision",help="Previously published source revision explicitly retired by this complete project snapshot.")
    p=cmds.add_parser("prepare-review",help="Prepare an exact reviewer export offline from an explicit snapshot selection.")
    p.add_argument("--snapshot",type=Path,required=True)
    p.add_argument("--selection",type=Path,required=True)
    p.add_argument("--collection",required=True)
    p.add_argument("--attachments-root",type=Path)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--dry-run",action="store_true")
    p=cmds.add_parser("prepare-kit",help="Preview or prepare a kit from an exact, explicitly selected reviewer candidate offline.")
    p.add_argument("--candidate",type=Path,required=True)
    p.add_argument("--selection",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--dry-run",action="store_true")
    p=cmds.add_parser("pack-kit",help="Create a local ZIP from an exact final review export without publishing it.")
    p.add_argument("--export",type=Path,required=True)
    p.add_argument("--project",choices=[project for project in ADAPTERS if project!="offsec-gym"],required=True)
    p.add_argument("--kit",required=True)
    p.add_argument("--out",type=Path,required=True)
    p=cmds.add_parser("verify-kit",help="Read and verify a local kit ZIP or extracted directory without executing any member.")
    p.add_argument("--file",type=Path,required=True)
    p.add_argument("--manifest-sha256",help="Expected kit index digest from the authenticated reviewer page.")
    for command in ("validate","plan","approve","publish","verify","export-offline"):
        p=cmds.add_parser(command)
        p.add_argument("--export",type=Path,required=True)
        if command!="validate":
            p.add_argument("--collection",default="arim-labs")
        if command in ("plan","publish"):
            p.add_argument("--db-used",type=int)
            p.add_argument("--storage-used",type=int)
        if command=="plan":
            p.add_argument("--show-record-ids",action="store_true",help="Include exact stored IDs for local correction review.")
        if command=="approve":
            p.add_argument("--manifest-sha256",required=True)
        if command=="publish":
            mode=p.add_mutually_exclusive_group(required=True)
            mode.add_argument("--dry-run",action="store_true")
            mode.add_argument("--confirm-manifest")
        if command=="verify":
            p.add_argument("--batch")
        if command=="export-offline":
            p.add_argument("--out",type=Path,required=True)
    for command in ("grant","revoke","revoke-record"):
        p=cmds.add_parser(command)
        p.add_argument("--collection",default="arim-labs")
        p.add_argument("--user" if command!="revoke-record" else "--record",type=UUID,required=True)
        if command=="grant":
            p.add_argument("--expires")
        mode=p.add_mutually_exclusive_group(required=True)
        mode.add_argument("--dry-run",action="store_true")
        mode.add_argument("--confirm",action="store_true")
    return parser


def action(a):
    if a.command=="prepare-review":
        return prepare_review(a.snapshot,a.selection,a.collection,a.out,
                              dry_run=a.dry_run,attachments_root=a.attachments_root)
    if a.command=="prepare-kit":
        return prepare_kit(a.candidate,a.selection,a.out,dry_run=a.dry_run)
    if a.command=="pack-kit":
        return pack_kit(a.export,a.project,a.kit,a.out)
    if a.command=="verify-kit":
        return verify_kit(a.file,a.manifest_sha256)
    if a.command=="inventory":
        roots=tomllib.loads(a.config.read_text(encoding="utf-8"))["sources"]
        rows=[]
        for slug,adapter in ADAPTERS.items():
            root=(a.config.parent/roots[slug]).resolve() if slug in roots else None
            try:
                entry=adapter.discover(root) if root is not None and root.is_dir() else {"project":slug,"status":"unavailable"}
            except (CalledProcessError,OSError):
                entry={"project":slug,"status":"unavailable"}
            rows.append(entry)
        if a.out:
            a.out.mkdir(parents=True,exist_ok=True)
            write(a.out,"inventory.json",canonical(rows),"wb")
        return rows
    if a.command=="extract":
        rows=ADAPTERS[a.project].public_records(a.source)
        if a.projection:
            extra=[parse_record(strict_json(line)) for line in bounded(a.projection,MAX_METADATA).splitlines()]
            if any(r.classification!="approved_reviewer" or r.body.get("project")!=a.project or r.kind not in
                   {"task","run","event","artifact","dataset"} for r in extra):
                raise ValueError("Only reviewer-safe projections for the chosen project are accepted")
            by_identity={(r["kind"],r["body"].get("id")):i for i,r in enumerate(rows) if r["kind"]=="dataset"}
            for rec in extra:
                item=rec.model_dump()
                location=by_identity.get((rec.kind,rec.body["id"]))
                if location is None:
                    rows.append(item)
                else:
                    if rows[location]["classification"]=="approved_reviewer":
                        raise ValueError("Duplicate dataset projection")
                    rows[location]=item
        return make_export(rows,a.out,a.collection,a.blobs,{a.project:a.supersede_revision} if a.supersede_revision else None)
    if a.command in {"grant","revoke","revoke-record"}:
        if a.command=="revoke-record":
            plan={"collection_slug":a.collection,"record_uuid":str(a.record)}
            return plan if a.dry_run else {"revoked":Remote().rpc("explorer_revoke_record",**plan)}
        expiry=getattr(a,"expires",None)
        if expiry:
            when=datetime.fromisoformat(expiry)
            if when.tzinfo is None or when<=datetime.now(timezone.utc):
                raise ValueError("Membership expiry must be a future timestamp with timezone")
        plan={"collection_slug":a.collection,"reviewer_user":str(a.user),"enable_reviewer":a.command=="grant","expiry":expiry}
        if not a.dry_run:
            Remote().rpc("explorer_membership",**plan)
        return plan

    manifest,records,digest=validate(a.export)
    if getattr(a,"collection",manifest.collection)!=manifest.collection:
        raise ValueError("Collection differs from export manifest")
    if a.command=="validate":
        return {"manifestSha256":digest,"counts":manifest.counts,"revisions":manifest.revisions}
    if a.command=="approve":
        if a.manifest_sha256!=digest:
            raise ValueError("Approval must match the exact reviewed manifest digest")
        receipt=Approval(schemaVersion="1.0",manifestSha256=digest,collection=manifest.collection,
                         decision="approved",approvedAt=datetime.now(timezone.utc).isoformat())
        try:
            write(a.export,"approval.json",canonical(receipt.model_dump()))
        except FileExistsError:
            require_approval(a.export,digest,manifest.collection)
        return {"approvedManifestSha256":digest,"collection":manifest.collection}
    if a.command=="export-offline":
        if a.collection!="arim-labs":
            raise ValueError("The offline viewer supports the ARIM Labs collection")
        require_approval(a.export,digest,manifest.collection)
        payload=canonical({"schemaVersion":"1.0","collection":a.collection,
                           "records":[{"kind":r.kind,"body":r.body} for r in records]})
        if len(payload)>MAX_METADATA:
            raise ValueError("Offline metadata exceeds browser limit")
        a.out.mkdir(parents=True,exist_ok=True)
        write(a.out,"metadata.json",payload)
        return {"records":len(records),"metadataBytes":len(payload)}
    if a.command=="verify":
        if a.batch and a.batch!=digest:
            raise ValueError("Batch must match the supplied export")
        require_approval(a.export,digest,manifest.collection)
        return verify(manifest,records,digest)
    estimates=quota(manifest,records,a.db_used if a.db_used is not None else 0,
                    a.storage_used if a.storage_used is not None else 0)
    approved=False
    if confined(a.export,"approval.json").exists():
        require_approval(a.export,digest,manifest.collection)
        approved=True
    if a.command=="plan" or a.dry_run:
        plan={"manifestSha256":digest,"collection":manifest.collection,"counts":manifest.counts,"supersedes":manifest.supersedes,
                "approved":approved,"usageSupplied":a.db_used is not None and a.storage_used is not None,
                "remoteConflicts":"not checked by offline plan","files":[f.model_dump() for f in manifest.files],**estimates}
        if manifest.schemaVersion=="1.1":
            plan["reviewRelease"]=manifest.reviewRelease.model_dump()
        if getattr(a,"show_record_ids",False):
            plan["records"]=[{k:row[k] for k in ("id","kind","project","key")} for row in request_rows(manifest,records)]
        return plan
    if a.db_used is None or a.storage_used is None:
        raise ValueError("Live publication requires current owner-observed DB and storage usage in bytes")
    if a.confirm_manifest!=digest:
        raise ValueError("Confirmation must match the reviewed manifest")
    return publish(a.export,manifest,records,digest)


def main(argv=None):
    try:
        result=action(argument_parser().parse_args(argv))
    except ValidationError:
        print("Error: input does not match its versioned contract",file=sys.stderr)
        return 2
    except HTTPError as e:
        print(f"Error: remote service returned HTTP {e.code}. Inspect the local failure receipt if present.",file=sys.stderr)
        return 2
    except (ValueError,OSError,URLError,CalledProcessError,KeyError) as e:
        print(f"Error: {e}",file=sys.stderr)
        return 2
    print(json.dumps(result,indent=2,ensure_ascii=True))
    return 0


if __name__=="__main__":
    sys.exit(main())
