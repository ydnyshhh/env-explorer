-- Run against a disposable local database with the migrations loaded.
-- All rows and receipts are synthetic and the transaction rolls back.
begin;

create function pg_temp.item(kind text, key text, body jsonb, snapshot text default null, digest text default null)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id',md5(concat_ws(':',snapshot,kind,key))::uuid,'kind',kind,'project','synthetic-workspace-gym',
    'key',key,'revision',repeat('a',40),
    'classification',case when snapshot is null then 'public_documentation' else 'approved_reviewer' end,
    'body',body || case when kind='project' then jsonb_build_object('slug',key,'sha',repeat('a',40))
                       else jsonb_build_object('project','synthetic-workspace-gym','id',key) end
                || case when snapshot is null then '{}'::jsonb else jsonb_build_object('lineage',jsonb_build_object(
                     'schemaVersion','1.0','snapshotId',snapshot,'snapshotSha256',digest,'artifactId','toy-capture',
                     'artifactSha256',repeat('e',64),'sourceCheckout',repeat('f',40),
                     'protocol','toy-reports','projectionVersion','prepare-review/1.0'
                   )) end
  )
$$;

create function pg_temp.batch(snapshot text, digest text, corrections jsonb default '[]')
returns jsonb language sql as $$
  select jsonb_build_object('collection','r1-toy','schemaVersion','1.1','adapterVersion','1.1.0',
    'revisions',jsonb_build_object('synthetic-workspace-gym',repeat('a',40)),'supersedes','{}'::jsonb,
    'reviewRelease',jsonb_build_object('snapshotId',snapshot,'snapshotSha256',digest,
      'selectionSha256',repeat('d',64),'corrections',corrections))
$$;

create function pg_temp.correction(prior jsonb)
returns jsonb language sql as $$
  select jsonb_build_object('kind',prior->>'kind','project',prior->>'project',
      'id',prior->>'key','previousRecordId',prior->>'id')
$$;

create function pg_temp.reject(batch_digest text, manifest jsonb, items jsonb, expected_message text)
returns void language plpgsql as $$
begin
  perform public.explorer_publish('r1-toy',batch_digest,manifest,items);
  raise exception 'Unexpected success';
exception when others then
  if position(expected_message in sqlerrm)=0 then raise; end if;
end
$$;

do $$
declare
  target uuid;
  base jsonb := jsonb_build_array(
    pg_temp.item('project','synthetic-workspace-gym','{"title":"Toy project"}'),
    pg_temp.item('environment','toy-environment','{"key":"toy-environment","title":"Toy environment"}'),
    pg_temp.item('study','toy-public-study','{"title":"Published toy aggregate","metrics":[{"value":3}]}')
  );
  legacy jsonb := '{"collection":"r1-toy","schemaVersion":"1.0"}';
  snapshot_a text := repeat('1',64);
  snapshot_b text := repeat('2',64);
  snapshot_c text := repeat('3',64);
  snapshot_d text := repeat('4',64);
  a jsonb := pg_temp.batch('a',snapshot_a);
  b jsonb := pg_temp.batch('b',snapshot_b);
  task_a jsonb := pg_temp.item('task','toy-task-a','{"environment":"toy-environment","title":"Toy task A"}','a',snapshot_a);
  run_a jsonb := pg_temp.item('run','toy-run-a','{"study":"toy-public-study","task":"toy-task-a","title":"Toy run A"}','a',snapshot_a);
  dataset_a jsonb := pg_temp.item('dataset','toy-dataset-a','{"taskIds":["toy-task-a"],"population":"Toy population"}','a',snapshot_a);
  task_b jsonb := pg_temp.item('task','toy-task-b','{"environment":"toy-environment","title":"Toy task B"}','b',snapshot_b);
  run_b jsonb := pg_temp.item('run','toy-run-b','{"study":"toy-public-study","task":"toy-task-b","title":"Toy run B"}','b',snapshot_b);
  solo_b jsonb := pg_temp.item('dataset','toy-profile','{"taskIds":[],"population":"Synthetic profile"}','b',snapshot_b);
  solo_d jsonb := pg_temp.item('dataset','toy-profile','{"taskIds":[],"population":"Corrected population"}','d',snapshot_d);
  task_corrected jsonb := pg_temp.item('task','toy-task-a','{"environment":"toy-environment","title":"Corrected toy task A"}','c',snapshot_c);
  run_corrected jsonb := pg_temp.item('run','toy-run-a','{"study":"toy-public-study","task":"toy-task-a","title":"Corrected toy run A"}','c',snapshot_c);
  dataset_corrected jsonb := pg_temp.item('dataset','toy-dataset-a','{"taskIds":["toy-task-a"],"population":"Toy population"}','c',snapshot_c);
  corrected_b jsonb := pg_temp.item('run','toy-run-b','{"study":"toy-public-study","task":"toy-task-b","title":"Corrected toy run B"}','c',snapshot_c);
  rows_a jsonb := base || jsonb_build_array(task_a,run_a,dataset_a);
  rows_b jsonb := base || jsonb_build_array(task_b,run_b);
  readback_a jsonb;
  legacy_readback jsonb;
  c jsonb;
begin
  insert into public.collections(slug,name,enabled) values('r1-toy','Synthetic R1 fixture',true) returning id into target;
  if has_function_privilege('authenticated','public.explorer_publish(text,text,jsonb,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.explorer_publish(text,text,jsonb,jsonb)','EXECUTE')
    or not has_function_privilege('service_role','public.explorer_publish(text,text,jsonb,jsonb)','EXECUTE')
    or has_table_privilege('authenticated','explorer_private.review_corrections','SELECT')
  then raise exception 'Review release privileges changed'; end if;
  perform public.explorer_publish('r1-toy',repeat('0',64),legacy,base);
  legacy_readback := public.explorer_verify('r1-toy',repeat('0',64));
  perform public.explorer_publish('r1-toy',repeat('a',64),a,rows_a);
  readback_a := public.explorer_verify('r1-toy',repeat('a',64));
  perform public.explorer_publish('r1-toy',repeat('b',64),b,rows_b);
  perform public.explorer_publish('r1-toy',repeat('4',64),b,base || solo_b);
  if (public.explorer_publish('r1-toy',repeat('a',64),a,rows_a)->>'reused') is distinct from 'true' then
    raise exception 'Exact retry did not reuse its batch';
  end if;
  perform pg_temp.reject(repeat('a',64),a,rows_a - 3 || jsonb_build_array(rows_a->0),'Batch record IDs must be unique');
  perform pg_temp.reject(repeat('c',64),pg_temp.batch('a',snapshot_b),base || task_b,'Review snapshot identity conflict');
  perform pg_temp.reject(repeat('c',64),a,base || jsonb_set(task_a,'{body,lineage,artifactSha256}',
    to_jsonb(repeat('a',64))),'Review artifact identity conflict');
  perform pg_temp.reject(repeat('c',64),a,base || jsonb_set(task_a,'{body,title}','"Different toy text"'),'Record identity conflict');
  perform pg_temp.reject(repeat('c',64),legacy,base || task_b,'Review lineage requires manifest version 1.1');
  perform pg_temp.reject(repeat('c',64),pg_temp.batch('c',snapshot_c),base || task_corrected,'records_active_identity');
  perform pg_temp.reject(repeat('c',64),b,base || run_b,'Required approved reference unavailable');
  perform pg_temp.reject(repeat('c',64),pg_temp.batch('c',snapshot_c,jsonb_build_array(pg_temp.correction(task_a))),
    base || task_corrected,'active dependent records');

  -- A replacement cannot link to a task from a different data snapshot.
  perform pg_temp.reject(repeat('c',64),pg_temp.batch('c',snapshot_c,jsonb_build_array(pg_temp.correction(run_b))),
    base || jsonb_build_array(task_b,corrected_b),'does not match release lineage');

  c := pg_temp.batch('c',snapshot_c,jsonb_build_array(pg_temp.correction(task_a),pg_temp.correction(run_a),pg_temp.correction(dataset_a)));
  perform public.explorer_publish('r1-toy',repeat('c',64),c,base || jsonb_build_array(task_corrected,run_corrected,dataset_corrected));
  if exists (
    select from public.research_records r where r.collection_id=target
      and r.id in ((task_a->>'id')::uuid,(run_a->>'id')::uuid,(dataset_a->>'id')::uuid)
      and r.revoked_at is null
  ) or not exists (
    select from public.research_records r where r.id=(task_b->>'id')::uuid and r.revoked_at is null
  ) then raise exception 'Correction did not retire exactly the selected IDs'; end if;
  if (select count(*) from explorer_private.review_corrections r where r.collection_id=target and r.digest=repeat('c',64))<>3
    or not exists (
      select from explorer_private.review_corrections r where r.collection_id=target
        and r.previous_record_id=(task_a->>'id')::uuid and r.replacement_record_id=(task_corrected->>'id')::uuid
    )
  then raise exception 'Correction audit mismatch'; end if;
  if not exists (
    select from explorer_private.record_links l where l.collection_id=target and l.relation='task'
      and l.child_id=(dataset_corrected->>'id')::uuid and l.parent_id=(task_corrected->>'id')::uuid
  ) or exists (
    select from explorer_private.record_links l
    join public.research_records child on child.id=l.child_id
    join public.research_records parent on parent.id=l.parent_id
    where l.collection_id=target and child.revoked_at is null and (
      parent.revoked_at is not null or (
        parent.body ? 'lineage' and child.body->'lineage'->>'snapshotId' is distinct from parent.body->'lineage'->>'snapshotId'
      )
    )
  ) then raise exception 'Active record links cross snapshot or retirement boundary'; end if;
  if public.explorer_verify('r1-toy',repeat('a',64)) is distinct from readback_a
    or public.explorer_verify('r1-toy',repeat('0',64)) is distinct from legacy_readback
    or (public.explorer_publish('r1-toy',repeat('a',64),a,rows_a)->>'reused') is distinct from 'true'
  then raise exception 'Prior readback or public aggregate changed'; end if;
  perform public.explorer_publish('r1-toy',repeat('5',64),
    pg_temp.batch('d',snapshot_d,jsonb_build_array(pg_temp.correction(solo_b))),base || solo_d);
  if (select count(*) from explorer_private.review_corrections r where r.collection_id=target and r.digest=repeat('5',64))<>1
    or not exists (
      select from explorer_private.review_corrections r where r.collection_id=target
        and r.previous_record_id=(solo_b->>'id')::uuid and r.replacement_record_id=(solo_d->>'id')::uuid
    ) then raise exception 'Single-record correction mismatch'; end if;
end
$$;

rollback;
