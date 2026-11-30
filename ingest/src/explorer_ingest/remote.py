from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, HTTPRedirectHandler, build_opener
import json
import os
import re

from .adapters import identity, record_id
from .validation import MAX_OBJECT, bounded, canonical, confined, require_approval


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Remote:
    def __init__(self):
        self.url=os.environ.get("EXPLORER_SUPABASE_URL","").rstrip("/")
        self.key=os.environ.get("EXPLORER_SUPABASE_SERVICE_KEY","")
        local=re.fullmatch(r"http://(?:127\.0\.0\.1|localhost):[0-9]{2,5}",self.url)
        hosted=re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co",self.url)
        if not (local or hosted) or not self.key:
            raise ValueError("Set the exact Supabase URL and local-only admin key")
        if not local and not self.key.startswith(("sb_secret_","eyJ")):
            raise ValueError("This external action requires an admin key")
        self.opener=build_opener(NoRedirect())

    def call(self,path,method="GET",body=None,content_type="application/json",private_download=False):
        headers={"apikey":self.key,"Content-Type":content_type}
        if not self.key.startswith("sb_secret_"):
            headers["Authorization"]="Bearer "+self.key
        if content_type=="application/octet-stream":
            headers["x-upsert"]="false"
        req=Request(self.url+path,data=body,headers=headers,method=method)
        with self.opener.open(req,timeout=45) as response:
            data=response.read(MAX_OBJECT+1)
        if len(data)>MAX_OBJECT:
            raise ValueError("Remote response exceeded transfer limit")
        return data if private_download else json.loads(data or "null")

    def rpc(self,name,**body):
        return self.call("/rest/v1/rpc/"+name,method="POST",body=canonical(body))

    def artifact(self,path):
        return self.call("/storage/v1/object/authenticated/research-artifacts/"+quote(path,safe="/"),private_download=True)

    def stage(self,path,expected):
        encoded=quote(path,safe="/")
        try:
            self.call("/storage/v1/object/research-artifacts/"+encoded,method="POST",body=expected,content_type="application/octet-stream")
        except HTTPError as error:
            if error.code not in (400,409):
                raise
            # Storage can report Duplicate as HTTP 400 or 409. Read back exact bytes.
        actual=self.artifact(path)
        if len(actual)!=len(expected) or sha256(actual).digest()!=sha256(expected).digest():
            raise ValueError("Storage object differs from exact approved bytes")


def request_rows(manifest,records):
    rows=[]
    for record in records:
        kind,project,key=identity(record.kind,record.body)
        revision=manifest.revisions[project]
        rows.append({"id":record_id(kind,record.body,revision,manifest.collection),"kind":kind,
                     "project":project,"key":key,"revision":revision,"classification":record.classification,"body":record.body})
    return rows


def publish(folder,manifest,records,digest):
    require_approval(folder,digest,manifest.collection)
    remote=Remote()
    staged=set()
    try:
        for record in records:
            if record.kind!="artifact":
                continue
            b=record.body
            if b["objectPath"] in staged:
                continue
            data=bounded(confined(folder,f"blobs/{b['sha256']}.{b['format']}"))
            if len(data)!=b["bytes"] or sha256(data).hexdigest()!=b["sha256"]:
                raise ValueError("Artifact bytes changed after validation")
            remote.stage(b["objectPath"],data)
            staged.add(b["objectPath"])
        response=remote.rpc("explorer_publish",collection_slug=manifest.collection,manifest_digest=digest,
                            manifest_body=manifest.model_dump(),payload=request_rows(manifest,records))
        if not response or response.get("batch")!=digest or response.get("records")!=len(records):
            raise ValueError("Remote batch receipt differs from approved manifest")
    except Exception as e:
        receipt=confined(folder,"failure.json")
        with receipt.open("wb") as file:
            file.write(canonical({"batch":digest,"objectsChecked":sorted(staged),"failure":type(e).__name__,
                                  "state":"commit unconfirmed; verify before cleanup"}))
        raise
    return response


def verify(manifest,records,digest):
    remote=Remote()
    response=remote.rpc("explorer_verify",collection_slug=manifest.collection,manifest_digest=digest)
    expected=[{k:r[k] for k in ("id","classification","kind","body")} for r in request_rows(manifest,records)]
    if not response or response.get("manifest")!=manifest.model_dump() or response.get("records")!=len(expected):
        raise ValueError("No matching committed remote batch")
    if sorted(response["items"],key=lambda r:r["id"])!=sorted(expected,key=lambda r:r["id"]):
        raise ValueError("Remote records differ from the approved export")
    objects=set()
    for item in expected:
        if item["kind"]=="artifact":
            b=item["body"]
            if b["objectPath"] in objects:
                continue
            data=remote.artifact(b["objectPath"])
            if len(data)!=b["bytes"] or sha256(data).hexdigest()!=b["sha256"]:
                raise ValueError("Remote artifact differs from the approved export")
            objects.add(b["objectPath"])
    return {"batch":digest,"verifiedRecords":len(expected),"verifiedObjects":len(objects)}
