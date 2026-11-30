"""End-to-end synthetic local publication through the owner CLI."""
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from uuid import uuid4
import os
import re

from explorer_ingest.cli import main, make_export

api=os.environ.get("EXPLORER_SUPABASE_URL","")
pg_container=os.environ.get("EXPLORER_TEST_PG_CONTAINER","supabase_db_environment-explorer-local")
if not re.fullmatch(r"http://127\.0\.0\.1:[0-9]{2,5}",api):
    raise SystemExit("This test uses only the explorer's disposable local API.")

project="synthetic-workspace-gym"
revision="d"*40
collection="test-cli-"+uuid4().hex[:8]
source={"path":"README.md","start":1}
data=b"Synthetic local CLI round trip\n"
fingerprint=sha256(data).hexdigest()
scope=sha256((project+"/"+revision).encode()).hexdigest()

rows=[
    {"kind":"project","classification":"public_documentation","body":{
      "slug":project,"title":"Synthetic test project","sha":revision,"question":"Fixture question",
      "method":"Fixture method","limits":"Disposable local integration test","license":"Fixture",
      "icon":"FolderCode","domain":"Fixture","source":source}},
    {"kind":"dataset","classification":"approved_reviewer","body":{
      "project":project,"id":"synthetic-cli-dataset","title":"Synthetic fixture","population":"One synthetic file",
      "qualification":"Disposable local integration test","artifactIds":["synthetic-cli-file"],"source":source}},
    {"kind":"artifact","classification":"approved_reviewer","body":{
      "project":project,"id":"synthetic-cli-file","title":"Synthetic fixture file","bucket":"research-artifacts",
      "objectPath":f"approved/{collection}/{scope}/{fingerprint}.txt","bytes":len(data),
      "sha256":fingerprint,"format":"txt","source":source}},
]
run(["docker","exec","-i",pg_container,"psql","-U","postgres","-d",
     "postgres","-q","-v","ON_ERROR_STOP=1"],input=(
    f"insert into public.collections(slug,name,enabled) values ('{collection}','Synthetic publication fixture',true);"
),text=True,check=True)
qa=Path(".local/qa")
qa.mkdir(parents=True,exist_ok=True)
with TemporaryDirectory(dir=qa) as tmp:
    root=Path(tmp)
    (root/"blobs").mkdir()
    (root/"blobs"/(fingerprint+".txt")).write_bytes(data)
    folder=root/"export"
    digest=make_export(rows,folder,collection,root)["manifestSha256"]
    args=["--export",str(folder),"--collection",collection]
    assert main(["publish",*args,"--dry-run"])==0
    assert main(["approve",*args,"--manifest-sha256",digest])==0
    live=["publish",*args,"--confirm-manifest",digest,"--db-used","0","--storage-used","0"]
    assert main(live)==0
    assert main(live)==0
    assert main(["verify",*args,"--batch",digest])==0
