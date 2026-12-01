-- Run with the migrations loaded in disposable PostgreSQL.
begin;
do $$
declare
  target uuid;
  records jsonb;
  manifest jsonb := '{"schemaVersion":"1.0","collection":"toy-refresh"}';
  batch text := repeat('d',64);
  fixture_id uuid := gen_random_uuid();
  rev text := repeat('a',40);
begin
  insert into public.collections(slug,name,enabled)
  values ('toy-refresh','Synthetic refresh fixture',true) returning id into target;
  records := jsonb_build_array(jsonb_build_object(
    'kind','project','project','policy-shift','key','policy-shift','id',fixture_id,'revision',rev,
    'classification','public_documentation','body',jsonb_build_object('slug','policy-shift','sha',rev,'title','Formatting fixture')
  ));
  perform public.explorer_publish('toy-refresh',batch,manifest,records);
  if (select evidence_revision from public.collections where id=target)<>1 then
    raise exception 'Committed batch did not advance the collection revision';
  end if;
  perform public.explorer_publish('toy-refresh',batch,manifest,records);
  if (select evidence_revision from public.collections where id=target)<>1 then
    raise exception 'Idempotent retry changed the collection revision';
  end if;
  perform public.explorer_revoke_record('toy-refresh',fixture_id);
  if (select evidence_revision from public.collections where id=target)<>2 then
    raise exception 'Record revocation did not advance the collection revision';
  end if;
  perform public.explorer_revoke_record('toy-refresh',fixture_id);
  if (select evidence_revision from public.collections where id=target)<>2 then
    raise exception 'An empty record retirement changed the collection revision';
  end if;
end
$$;
rollback;
