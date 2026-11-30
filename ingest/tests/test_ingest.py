from hashlib import sha256
from pathlib import Path
from subprocess import run
import json

import pytest

from explorer_ingest.adapters import ADAPTERS, CATALOG, record_id
from explorer_ingest.cli import make_export, main
from explorer_ingest.validation import bounded, confined, parse_record, quota, strict_json, validate


def entries(project):
    data=json.loads(CATALOG.read_text(encoding="utf-8"))
    kinds={"projects":"project","environments":"environment","studies":"study","datasets":"dataset","graphs":"graph"}
    return [{"kind":kind,"classification":"public_documentation","body":r}
            for key,kind in kinds.items() for r in data[key] if r.get("project",r.get("slug"))==project]


@pytest.mark.parametrize("slug,environment_count",[("policy-shift",16),("rewardhack-gym",20),
                                                  ("synthetic-workspace-gym",17),("offsec-gym",3)])
def test_exact_reviewed_metadata(tmp_path,slug,environment_count):
    rows=entries(slug)
    result=make_export(rows,tmp_path/"export","arim-labs")
    manifest,records,digest=validate(tmp_path/"export")
    assert manifest.counts["environment"]==environment_count
    assert result["manifestSha256"]==digest
    assert not any(r.kind in {"task","run","artifact"} for r in records)
    first=record_id("project",rows[0]["body"],manifest.revisions[slug],"arim-labs")
    assert first==record_id("project",rows[0]["body"],manifest.revisions[slug],"arim-labs")
    assert first!=record_id("project",rows[0]["body"],manifest.revisions[slug],"second")


@pytest.mark.parametrize("slug",ADAPTERS)
def test_discovery_and_unreviewed_revision(tmp_path,slug):
    def git(*args):
        run(["git","-C",str(tmp_path),*args],check=True,capture_output=True)
    git("init")
    (tmp_path/"README.md").write_text("Source-shaped synthetic fixture.",encoding="utf-8")
    git("add","README.md")
    git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","test source shape")
    assert ADAPTERS[slug].discover(tmp_path)["files"]["README.md"]=="public_documentation"
    with pytest.raises(ValueError,match="no reviewed public adapter"):
        ADAPTERS[slug].public_records(tmp_path)


def test_approval_digest_quota_and_offline_no_network(tmp_path,monkeypatch):
    monkeypatch.setattr("explorer_ingest.remote.build_opener",lambda *a:pytest.fail("Offline command opened the network"))
    folder=tmp_path/"export"
    digest=make_export(entries("policy-shift"),folder,"arim-labs")["manifestSha256"]
    assert main(["plan","--export",str(folder)])==0
    assert main(["approve","--export",str(folder),"--manifest-sha256","a"*64])==2
    assert main(["approve","--export",str(folder),"--manifest-sha256",digest])==0
    assert main(["approve","--export",str(folder),"--manifest-sha256",digest])==0
    assert main(["publish","--export",str(folder),"--dry-run"])==0
    assert main(["export-offline","--export",str(folder),"--out",str(tmp_path/"offline")])==0
    manifest,records,_=validate(folder)
    with pytest.raises(ValueError,match="hard ceiling"):
        quota(manifest,records,350_000_000,0)
    (folder/"records.jsonl").write_bytes(b"{}\n")
    with pytest.raises(ValueError,match="digest"):
        validate(folder)


@pytest.mark.parametrize("path",["../source","/etc/password","hidden/.secret","one/../two","C:\\Users","one//two"])
def test_export_paths(tmp_path,path):
    with pytest.raises(ValueError):
        confined(tmp_path,path)


def test_bounded_file_rejects_oversize(tmp_path):
    artifact=tmp_path/"fixture.txt"
    artifact.write_bytes(b"small synthetic text")
    with pytest.raises(ValueError,match="oversized"):
        bounded(artifact,4)


def test_unknown_sensitive_and_graph_fields():
    rows=entries("offsec-gym")
    with pytest.raises(ValueError):
        parse_record({**rows[0],"classification":"pending_review"})
    with pytest.raises(ValueError,match="Invalid project"):
        parse_record({**rows[0],"body":{**rows[0]["body"],"unexpected":"x"}})
    with pytest.raises(ValueError,match="Duplicate"):
        strict_json(b'{"x":1,"x":2}')
    with pytest.raises(ValueError,match="Non-finite"):
        strict_json(b'{"x":NaN}')
    g=next(r for r in rows if r["kind"]=="graph")
    with pytest.raises(ValueError,match="graph"):
        parse_record({**g,"body":{**g["body"],"edges":[{"from":"not-a-node","to":"score","label":"bad"}]}})
    with pytest.raises(ValueError,match="sensitive"):
        parse_record({"kind":"dataset","classification":"approved_reviewer","body":{"project":"policy-shift",
          "id":"synthetic","title":"Sample","qualification":"For local mode","population":"One",
          "source":{"path":"trusted/evaluator.json","start":1}}})


def test_blob_ownership_hash_and_bytes(tmp_path):
    rows=entries("synthetic-workspace-gym")
    body=b"example,output\nitem,example\n"
    digest=sha256(body).hexdigest()
    rev=rows[0]["body"]["sha"]
    scope=sha256(("synthetic-workspace-gym/"+rev).encode()).hexdigest()
    asset={"kind":"artifact","classification":"approved_reviewer","body":{"project":"synthetic-workspace-gym",
           "id":"sample-file","title":"Synthetic local CSV","bucket":"research-artifacts","format":"csv",
           "objectPath":f"approved/arim-labs/{scope}/{digest}.csv","bytes":len(body),"sha256":digest,
           "source":{"path":"README.md","start":1}}}
    with pytest.raises(ValueError,match="owning record"):
        make_export(rows+[asset],tmp_path/"unowned","arim-labs",tmp_path)
    d=next(r for r in rows if r["kind"]=="dataset")
    d["body"]["artifactIds"]=["sample-file"]
    d["classification"]="approved_reviewer"
    (tmp_path/"blobs").mkdir()
    (tmp_path/"blobs"/(digest+".csv")).write_bytes(body)
    make_export(rows+[asset],tmp_path/"export","arim-labs",tmp_path)
    assert validate(tmp_path/"export")[0].counts["artifact"]==1
