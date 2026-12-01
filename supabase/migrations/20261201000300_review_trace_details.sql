-- Owner approval binds the bundle and summaries before this RPC. The database
-- independently enforces collection, record ownership, bounds and live access.
create function explorer_private.assert_review_trace_payload(payload jsonb, is_review boolean)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb;
  manifest jsonb;
  artifact jsonb;
  scope text;
  event_count bigint;
  first_event bigint;
  last_event bigint;
begin
  if not is_review then
    if exists (
      select from jsonb_array_elements(payload) p where p->'body' ?| array['traceRun','traceDetail']
    ) then raise exception 'Reviewer traces require release manifest version 1.1'; end if;
    return;
  end if;

  if exists (
    select from jsonb_array_elements(payload) p
    where (p->>'kind'<>'run' and p->'body' ? 'traceDetail')
       or (p->>'kind'<>'artifact' and p->'body' ? 'traceRun')
  ) then raise exception 'Reviewer trace metadata has the wrong record kind'; end if;

  for item in select p from jsonb_array_elements(payload) p where p->>'kind'='run' and p->'body' ? 'traceDetail' loop
    manifest := item->'body'->'traceDetail';
    if jsonb_typeof(manifest) is distinct from 'object'
      or manifest->>'schemaVersion' is distinct from '1.0'
      or manifest->>'run' is distinct from item->>'key'
      or manifest->>'projectionVersion' is distinct from 'review-trace/1.0'
      or manifest->>'completeness' is distinct from item->'body'->>'completeness'
      or coalesce(manifest->>'completeness','') not in ('complete','partial')
      or manifest - array['schemaVersion','run','artifactId','sha256','bytes','firstSequence','lastSequence','eventCount','completeness','projectionVersion'] <> '{}'::jsonb
      or item->>'project'='offsec-gym'
      or item->'body'->'validGrade' is distinct from 'true'::jsonb
      or coalesce(item->'body'->>'sourceStatus','') not in ('completed','submitted','reference_replayed')
      or coalesce(item->'body'->>'termination','submitted') not in ('submitted','completed','has_final_env_response')
      or coalesce(manifest->>'bytes','') !~ '^[1-9][0-9]{0,6}$'
      or coalesce(manifest->>'eventCount','') !~ '^[1-9][0-9]{0,2}$'
      or coalesce(manifest->>'firstSequence','') !~ '^(0|[1-9][0-9]{0,8})$'
      or coalesce(manifest->>'lastSequence','') !~ '^(0|[1-9][0-9]{0,8})$'
    then raise exception 'Invalid reviewer trace manifest'; end if;
    if (manifest->>'bytes')::integer > 2000000 or (manifest->>'eventCount')::integer > 500
    then raise exception 'Reviewer trace exceeds approved bounds'; end if;

    select p->'body' into artifact from jsonb_array_elements(payload) p
    where p->>'kind'='artifact' and p->>'project'=item->>'project' and p->>'key'=manifest->>'artifactId'
      and p->>'classification'='approved_reviewer';
    scope := encode(sha256(convert_to((item->>'project')||'/'||(item->>'revision')||'/trace/'||(item->>'key'),'UTF8')),'hex');
    if artifact is null or artifact->>'traceRun' is distinct from item->>'key'
      or artifact->>'sha256' is distinct from manifest->>'sha256'
      or artifact->>'bytes' is distinct from manifest->>'bytes'
      or coalesce(artifact->>'sha256','') !~ '^[a-f0-9]{64}$'
      or artifact->>'format' is distinct from 'json'
      or split_part(artifact->>'objectPath','/',3) is distinct from scope
      or split_part(artifact->>'objectPath','/',4) is distinct from (manifest->>'sha256')||'.json'
    then raise exception 'Reviewer trace artifact does not match its owner and scope'; end if;

    select count(*),min((p->'body'->>'sequence')::bigint),max((p->'body'->>'sequence')::bigint)
      into event_count,first_event,last_event
    from jsonb_array_elements(payload) p
    where p->>'kind'='event' and p->>'project'=item->>'project' and p->'body'->>'run'=item->>'key'
      and p->'body'->'lineage'=artifact->'lineage';
    if event_count is distinct from (manifest->>'eventCount')::bigint
      or first_event is distinct from (manifest->>'firstSequence')::bigint
      or last_event is distinct from (manifest->>'lastSequence')::bigint
    then raise exception 'Reviewer trace event range differs from manifest'; end if;
  end loop;

  if exists (
    select from jsonb_array_elements(payload) p
    where p->>'kind'='event' and not exists (
      select from jsonb_array_elements(payload) owner
        join jsonb_array_elements(payload) a on a->>'kind'='artifact'
          and a->>'project'=p->>'project' and a->>'key'=owner->'body'->'traceDetail'->>'artifactId'
      where owner->>'kind'='run' and owner->>'project'=p->>'project'
        and owner->>'key'=p->'body'->>'run' and p->'body'->'lineage'=a->'body'->'lineage'
    )
  ) then raise exception 'Reviewer events require their approved trace bundle'; end if;
end
$$;
revoke all on function explorer_private.assert_review_trace_payload(jsonb,boolean) from public,anon,authenticated;

create function explorer_private.has_live_trace_owner(collection uuid, artifact uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from explorer_private.record_links link
    join public.research_records a on a.collection_id=link.collection_id and a.id=link.parent_id
    join public.research_records r on r.collection_id=link.collection_id and r.id=link.child_id
    where link.collection_id=collection and link.parent_id=artifact and link.relation='artifact'
      and a.kind='artifact' and a.approved and a.revoked_at is null
      and r.kind='run' and r.approved and r.revoked_at is null
      and a.project_slug=r.project_slug and a.body->>'traceRun'=r.source_key
      and r.body->'traceDetail'->>'artifactId'=a.source_key
      and r.body->'traceDetail'->>'sha256'=a.body->>'sha256'
      and explorer_private.live_batch(collection,a.batch_digest)
      and explorer_private.live_batch(collection,r.batch_digest)
  )
$$;
revoke all on function explorer_private.has_live_trace_owner(uuid,uuid) from public,anon;
grant execute on function explorer_private.has_live_trace_owner(uuid,uuid) to authenticated;

alter policy approved_records on public.research_records to authenticated using (
  approved and revoked_at is null and explorer_private.live_batch(collection_id,batch_digest)
  and (kind<>'artifact' or not body ? 'traceRun' or explorer_private.has_live_trace_owner(collection_id,id))
);

alter table public.research_records add constraint reviewer_dataset_membership_cap check (
  case when kind='dataset' and body ? 'taskIds' then jsonb_array_length(body->'taskIds')<=25 else true end
);

create or replace function explorer_private.prepare_review_release(target uuid, manifest_body jsonb, payload jsonb)
returns uuid[] language plpgsql set search_path='' as $$
declare
  release jsonb := manifest_body->'reviewRelease';
  snapshot text := release->>'snapshotId';
  snapshot_digest text := release->>'snapshotSha256';
  retire uuid[];
  rec jsonb;
  receipt jsonb;
  correction jsonb;
begin
  if manifest_body->>'adapterVersion' is distinct from '1.1.0'
    or manifest_body->'supersedes' is distinct from '{}'::jsonb
    or coalesce(snapshot,'') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$'
    or coalesce(snapshot_digest,'') !~ '^[a-f0-9]{64}$'
    or coalesce(release->>'selectionSha256','') !~ '^[a-f0-9]{64}$'
    or jsonb_typeof(release->'corrections') is distinct from 'array'
    or not exists (select from jsonb_array_elements(payload) p where p->>'classification'='approved_reviewer')
  then raise exception 'Invalid review release' using errcode='22023'; end if;

  insert into explorer_private.review_snapshots values(target,snapshot,snapshot_digest) on conflict do nothing;
  if not exists (
    select from explorer_private.review_snapshots s
    where s.collection_id=target and s.snapshot_id=snapshot and s.snapshot_sha256=snapshot_digest
  ) then raise exception 'Review snapshot identity conflict' using errcode='22023'; end if;

  for rec in select value from jsonb_array_elements(payload) loop
    if rec->>'revision' is distinct from (manifest_body->'revisions'->>(rec->>'project'))
      or coalesce(rec->'body'->>'project',rec->'body'->>'slug') is distinct from rec->>'project'
      or coalesce(rec->'body'->>'key',rec->'body'->>'id',rec->'body'->>'slug') is distinct from rec->>'key'
    then raise exception 'Review record identity differs from manifest' using errcode='22023'; end if;
    receipt := rec->'body'->'lineage';
    if rec->>'classification'='public_documentation' then
      if receipt is not null then raise exception 'Public documentation cannot carry review lineage'; end if;
      continue;
    end if;
    if coalesce(rec->>'kind','') not in ('task','run','dataset','study','artifact','event')
      or rec->>'project'='offsec-gym'
      or jsonb_typeof(receipt) is distinct from 'object'
      or receipt->>'schemaVersion' is distinct from '1.0'
      or receipt->>'snapshotId' is distinct from snapshot
      or receipt->>'snapshotSha256' is distinct from snapshot_digest
      or receipt->>'projectionVersion' is distinct from 'prepare-review/1.0'
      or coalesce(receipt->>'artifactId','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$'
      or coalesce(receipt->>'artifactSha256','') !~ '^[a-f0-9]{64}$'
      or coalesce(receipt->>'sourceCheckout','') !~ '^[a-f0-9]{40}$'
      or coalesce(receipt->>'protocol','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$'
      or receipt - array['schemaVersion','snapshotId','snapshotSha256','projectionVersion','artifactId','artifactSha256','sourceCheckout','protocol'] <> '{}'::jsonb
      or (rec->>'kind'='artifact' and receipt->>'artifactSha256' is distinct from rec->'body'->>'sha256')
    then raise exception 'Reviewer record does not match release lineage' using errcode='22023'; end if;

    insert into explorer_private.review_artifact_receipts values(
      target,snapshot,rec->>'project',receipt->>'artifactId',receipt->>'artifactSha256',receipt->>'sourceCheckout'
    ) on conflict do nothing;
    if not exists (
      select from explorer_private.review_artifact_receipts a where a.collection_id=target and a.snapshot_id=snapshot
        and a.project_slug=rec->>'project' and a.artifact_id=receipt->>'artifactId'
        and a.artifact_sha256=receipt->>'artifactSha256' and a.source_checkout=receipt->>'sourceCheckout'
    ) then raise exception 'Review artifact identity conflict' using errcode='22023'; end if;
  end loop;

  select coalesce(array_agg((c->>'previousRecordId')::uuid),'{}'::uuid[]) into retire
    from jsonb_array_elements(release->'corrections') c;
  if cardinality(retire) > jsonb_array_length(payload)
    or (select count(distinct id) from unnest(retire) id) <> cardinality(retire)
  then raise exception 'Corrections must identify unique prior records' using errcode='22023'; end if;
  for correction in select value from jsonb_array_elements(release->'corrections') loop
    if not exists (
      select from public.research_records prior join jsonb_array_elements(payload) p on
        prior.kind=p->>'kind' and prior.project_slug=p->>'project' and prior.source_key=p->>'key'
        and prior.revision=p->>'revision' and prior.id<>(p->>'id')::uuid
      where prior.collection_id=target and prior.id=(correction->>'previousRecordId')::uuid
        and prior.kind=correction->>'kind' and prior.project_slug=correction->>'project' and prior.source_key=correction->>'id'
        and prior.approved and prior.revoked_at is null and prior.classification='approved_reviewer'
        and p->>'classification'='approved_reviewer'
        and prior.body->'lineage'->>'snapshotId' is distinct from snapshot
    ) then raise exception 'Active prior reviewer record does not match correction' using errcode='22023'; end if;
  end loop;
  if exists (
    select from explorer_private.record_links l join public.research_records r on r.id=l.child_id
    where l.collection_id=target and l.parent_id=any(retire) and r.revoked_at is null and not (r.id=any(retire))
  ) then raise exception 'Correction requires explicit replacements for active dependent records' using errcode='22023'; end if;
  if exists (
    select from explorer_private.record_links l join public.research_records artifact on artifact.id=l.parent_id
    where l.collection_id=target and l.child_id=any(retire) and l.relation='artifact'
      and artifact.revoked_at is null and not (artifact.id=any(retire))
      and not exists (
        select from explorer_private.record_links other join public.research_records owner on owner.id=other.child_id
        where other.collection_id=target and other.parent_id=artifact.id and other.relation='artifact'
          and owner.revoked_at is null and not (owner.id=any(retire))
      )
  ) then raise exception 'Correction requires explicit replacements for orphaned attachments' using errcode='22023'; end if;
  return retire;
end
$$;
revoke all on function explorer_private.prepare_review_release(uuid,jsonb,jsonb) from public,anon,authenticated;

create or replace function public.explorer_publish(collection_slug text, manifest_digest text, manifest_body jsonb, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target uuid;
 rec jsonb;
 existing public.research_records%rowtype;
 current_manifest jsonb;
 target_id uuid;
 source_id uuid;
 ref record;
 replacement record;
 retire uuid[];
 is_review boolean := manifest_body->>'schemaVersion'='1.1';
 n integer;
begin
 if coalesce(manifest_digest,'') !~ '^[a-f0-9]{64}$' or jsonb_typeof(payload) is distinct from 'array'
    or jsonb_array_length(payload) not between 1 and 5000 or pg_column_size(payload)>14000000
    or manifest_body->>'collection' is distinct from collection_slug
    or coalesce(manifest_body->>'schemaVersion','') not in ('1.0','1.1') then
   raise exception 'Invalid batch';
 end if;
 if (select count(distinct item->>'id') from jsonb_array_elements(payload) item)<>jsonb_array_length(payload) then
   raise exception 'Batch record IDs must be unique';
 end if;
 if not is_review and (manifest_body ? 'reviewRelease' or exists (
   select from jsonb_array_elements(payload) p where p->'body' ? 'lineage'
 )) then raise exception 'Review lineage requires manifest version 1.1' using errcode='22023'; end if;
 select id into strict target from public.collections where slug=collection_slug;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target::text,0));
 select manifest into current_manifest from explorer_private.batches where collection_id=target and digest=manifest_digest;
 if found then
   if current_manifest is distinct from manifest_body or
      (select count(*) from explorer_private.batch_items bi where bi.collection_id=target and bi.digest=manifest_digest)<>jsonb_array_length(payload) or
      exists(
        select 1 from jsonb_array_elements(payload) item
        where not exists (
          select 1 from explorer_private.batch_items bi join public.research_records rr on rr.id=bi.record_id
          where bi.collection_id=target and bi.digest=manifest_digest and rr.id=(item->>'id')::uuid
            and rr.body=item->'body' and rr.kind=item->>'kind' and rr.classification=item->>'classification'
            and rr.revision=item->>'revision'
        )
      ) then raise exception 'Batch identity conflict'; end if;
   return jsonb_build_object('batch',manifest_digest,'records',jsonb_array_length(payload),'reused',true);
 end if;
 perform explorer_private.assert_review_trace_payload(payload,is_review);
 if is_review then
   retire := explorer_private.prepare_review_release(target,manifest_body,payload);
   with changed as (
     update public.research_records set revoked_at=now()
     where collection_id=target and id=any(retire)
     returning id
   )
   insert into explorer_private.record_audit(collection_id,record_id) select target,id from changed;
 end if;
 for replacement in select key,value from jsonb_each_text(coalesce(nullif(manifest_body->'supersedes','null'::jsonb),'{}'::jsonb)) loop
   if replacement.value !~ '^[a-f0-9]{40}$' or not exists (
     select 1 from jsonb_array_elements(payload) p
     where p->>'kind'='project' and p->>'project'=replacement.key and p->>'revision'<>replacement.value
   ) or not exists (
     select 1 from public.research_records p where p.collection_id=target and p.kind='project'
       and p.project_slug=replacement.key and p.revision=replacement.value and p.approved and p.revoked_at is null
   ) then raise exception 'Active project revision to supersede is unavailable' using errcode='22023'; end if;
   if exists (
     select from public.research_records r where r.collection_id=target
       and r.project_slug=replacement.key and r.revision=replacement.value
       and r.revoked_at is null and r.body ? 'lineage'
   ) then raise exception 'Retire active review releases explicitly before changing the public revision' using errcode='22023'; end if;
   with changed as (
     update public.research_records r set revoked_at=now() where r.collection_id=target
       and r.project_slug=replacement.key and r.revision=replacement.value and r.revoked_at is null
     returning r.id
   )
   insert into explorer_private.record_audit(collection_id,record_id) select target,id from changed;
 end loop;
 insert into explorer_private.batches(collection_id,digest,manifest) values(target,manifest_digest,manifest_body);
 for rec in select value from jsonb_array_elements(payload) loop
   target_id := (rec->>'id')::uuid;
   select * into existing from public.research_records where id=target_id;
   if found then
     if existing.collection_id<>target or existing.body is distinct from rec->'body'
        or existing.kind is distinct from rec->>'kind' or existing.classification is distinct from rec->>'classification'
        or existing.revision is distinct from rec->>'revision' or not existing.approved or existing.revoked_at is not null then
       raise exception 'Record identity conflict';
     end if;
   else
     if rec->>'kind'='artifact' and (
        split_part(rec->'body'->>'objectPath','/',2) is distinct from collection_slug or
        not exists (select 1 from storage.objects where bucket_id='research-artifacts' and name=rec->'body'->>'objectPath')
     ) then raise exception 'Approved storage object unavailable'; end if;
     insert into public.research_records(id,collection_id,batch_digest,kind,project_slug,source_key,revision,classification,approved,body)
     values(target_id,target,manifest_digest,rec->>'kind',rec->>'project',rec->>'key',rec->>'revision',rec->>'classification',true,rec->'body');
   end if;
   insert into explorer_private.batch_items values(target,manifest_digest,target_id);
 end loop;

 for rec in select value from jsonb_array_elements(payload) loop
   target_id := (rec->>'id')::uuid;
   for ref in select * from (
     select 'project'::text as kind, rec->>'project' as source_key where rec->>'kind'<>'project'
     union all select 'environment',rec->'body'->>'environment' where rec->>'kind'='task'
     union all select 'study',rec->'body'->>'study' where rec->>'kind'='run'
     union all select 'task',rec->'body'->>'task' where rec->>'kind'='run' and rec->'body'->>'task' is not null
     union all select 'artifact',rec->'body'->'traceDetail'->>'artifactId'
       where rec->>'kind'='run' and rec->'body' ? 'traceDetail'
     union all select 'run',rec->'body'->>'run' where rec->>'kind'='event'
     union all select 'artifact',value from jsonb_array_elements_text(coalesce(rec->'body'->'artifactIds','[]'::jsonb))
     union all select 'task',value from jsonb_array_elements_text(coalesce(rec->'body'->'taskIds','[]'::jsonb))
   ) required loop
     select r.id into source_id from public.research_records r
     join explorer_private.batch_items bi on bi.collection_id=r.collection_id and bi.record_id=r.id
     where r.collection_id=target and r.kind=ref.kind and r.project_slug=rec->>'project' and r.source_key=ref.source_key
       and r.revision=rec->>'revision' and bi.digest=manifest_digest;
     if source_id is null then
       raise exception 'Required approved reference unavailable' using errcode='22023';
     end if;
     if is_review and exists (
       select from public.research_records r where r.id=target_id and r.batch_digest<>manifest_digest
     ) and not exists (
       select from explorer_private.record_links l where l.collection_id=target
         and l.child_id=target_id and l.parent_id=source_id and l.relation=ref.kind
     ) then raise exception 'Immutable review record reference conflict' using errcode='22023'; end if;
     insert into explorer_private.record_links values(target,target_id,source_id,ref.kind) on conflict do nothing;
   end loop;
   if rec->>'kind'='artifact' then
     if rec->'body' ? 'traceRun' then
       if not exists (
         select 1 from jsonb_array_elements(payload) owner_record
         where owner_record->>'project'=rec->>'project' and owner_record->>'kind'='run'
           and owner_record->>'key'=rec->'body'->>'traceRun'
           and owner_record->'body'->'traceDetail'->>'artifactId'=rec->>'key'
       ) or exists (
         select 1 from jsonb_array_elements(payload) p
         where p->>'project'=rec->>'project' and p->'body'->'artifactIds' ? (rec->>'key')
       ) then raise exception 'Trace artifact requires its exact run owner'; end if;
     elsif not exists (
       select 1 from jsonb_array_elements(payload) owner_record
       where owner_record->>'project'=rec->>'project' and owner_record->>'kind' in ('task','dataset')
         and owner_record->'body'->'artifactIds' ? (rec->>'key')
     ) then raise exception 'Artifact owner unavailable'; end if;
   end if;
 end loop;

 if is_review then
   insert into explorer_private.review_corrections(collection_id,digest,previous_record_id,replacement_record_id)
   select target,manifest_digest,(c->>'previousRecordId')::uuid,(p->>'id')::uuid
   from jsonb_array_elements(manifest_body->'reviewRelease'->'corrections') c
   join jsonb_array_elements(payload) p on
     p->>'kind'=c->>'kind' and p->>'project'=c->>'project' and p->>'key'=c->>'id';
 end if;
 select count(*) into n from explorer_private.batch_items where collection_id=target and digest=manifest_digest;
 update explorer_private.batches set committed_at=now() where collection_id=target and digest=manifest_digest;
 return jsonb_build_object('batch',manifest_digest,'records',n,'reused',false);
end
$$;
