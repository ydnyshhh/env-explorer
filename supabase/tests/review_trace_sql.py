"""Emit a rollback-only migration and RLS test from the synthetic R2 export."""

from argparse import ArgumentParser
import json
from pathlib import Path
from uuid import uuid4

from explorer_ingest.remote import request_rows
from explorer_ingest.validation import validate


def literal(value):
    return "'" + value.replace("'", "''") + "'"


def emit_fixture(folder):
    manifest, records, digest = validate(folder)
    payload = request_rows(manifest, records)
    options = dict(manifest.reviewRelease)
    if options["snapshotId"] != "toy-snapshot-a" or manifest.collection != "review-fixtures":
        raise ValueError("Use the synthetic trace fixture from test_review_trace.py")
    artifacts = [item for item in payload if item["kind"] == "artifact"]
    artifact = next(item for item in artifacts if item["body"].get("traceRun") == "toy-run-1")
    owner = next(item for item in payload if item["key"] == artifact["body"]["traceRun"] and item["kind"] == "run")
    file_path = literal(artifact["body"]["objectPath"])
    allowed = uuid4()
    outsider = uuid4()
    print(f"""
begin;
insert into auth.users(id,aud,role,email) values
  ('{allowed}','authenticated','authenticated','review-fixture@example.invalid'),
  ('{outsider}','authenticated','authenticated','other-fixture@example.invalid');
insert into public.collections(slug,name,enabled) values
  ('review-fixtures','Synthetic trace checks',true),('other-fixtures','Other collection',true);
select public.explorer_membership('review-fixtures','{allowed}',true,null);
select public.explorer_membership('other-fixtures','{outsider}',true,null);
""")
    for item in artifacts:
        print(f"insert into storage.objects(id,bucket_id,name) values(gen_random_uuid(),'research-artifacts',{literal(item['body']['objectPath'])});")
    print(f"""
select public.explorer_publish('review-fixtures','{digest}',
  {literal(json.dumps(manifest.model_dump(), ensure_ascii=True))}::jsonb,
  {literal(json.dumps(payload, ensure_ascii=True))}::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub','{allowed}',true);
do $$
begin
  if (select count(*) from public.research_records where kind='event')<>60
    or not exists (select from public.research_records where id='{artifact["id"]}')
    or not exists (select from storage.objects where name={file_path})
  then raise exception 'Authorized member cannot open the owned synthetic trace'; end if;
end
$$;
select set_config('request.jwt.claim.sub','{outsider}',true);
do $$
begin
  if exists (select from public.research_records where id='{artifact["id"]}')
    or exists (select from storage.objects where name={file_path})
  then raise exception 'Other-collection member can read the trace'; end if;
end
$$;

reset role;
set local role anon;
do $$
begin
  if exists (select from storage.objects where name={file_path})
  then raise exception 'Anonymous role can read the trace'; end if;
end
$$;
reset role;

-- Test the owner predicate independently of the cascading path. Even a bare
-- privileged owner-row retirement must prevent Storage and artifact visibility.
update public.research_records set revoked_at=now() where id='{owner["id"]}';
set local role authenticated;
select set_config('request.jwt.claim.sub','{allowed}',true);
do $$
begin
  if exists (select from public.research_records where id='{artifact["id"]}')
    or exists (select from storage.objects where name={file_path})
  then raise exception 'A trace is visible after its owner retired'; end if;
end
$$;
reset role;
update public.research_records set revoked_at=null where id='{owner["id"]}';
select public.explorer_revoke_record('review-fixtures','{owner["id"]}');
set local role authenticated;
select set_config('request.jwt.claim.sub','{allowed}',true);
do $$
begin
  if exists (select from public.research_records where kind='event')
    or exists (select from storage.objects where name={file_path})
  then raise exception 'Run revocation did not hide event and trace data'; end if;
end
$$;
reset role;
rollback;
""")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    emit_fixture(parser.parse_args().folder)
