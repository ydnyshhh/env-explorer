alter table public.collections add column public_browse boolean not null default false;

-- Public authorization binds to existing, immutable release record IDs.
-- Publishing a later batch does not grant public access to its contents.
create table explorer_private.public_record_grants (
  collection_id uuid not null,
  record_id uuid not null,
  primary key (collection_id,record_id),
  foreign key (collection_id,record_id) references public.research_records(collection_id,id)
);
revoke all on explorer_private.public_record_grants from public,anon,authenticated;

create function explorer_private.open_public_collection(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from public.collections c
    where c.id=target and c.public_browse and c.enabled
      and (c.expires_at is null or c.expires_at>now())
  )
$$;

create function explorer_private.public_release_record(target uuid, record_key uuid, batch text) returns boolean
language sql stable security definer set search_path='' as $$
  select explorer_private.open_public_collection(target) and exists (
    select from explorer_private.public_record_grants g
    join explorer_private.batches b on b.collection_id=g.collection_id
    where g.collection_id=target and g.record_id=record_key
      and b.digest=batch and b.committed_at is not null
  )
$$;

create function explorer_private.has_public_trace_owner(target uuid, artifact uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from explorer_private.record_links link
    join public.research_records a on a.collection_id=link.collection_id and a.id=link.parent_id
    join public.research_records r on r.collection_id=link.collection_id and r.id=link.child_id
    where link.collection_id=target and link.parent_id=artifact and link.relation='artifact'
      and a.kind='artifact' and a.approved and a.revoked_at is null
      and r.kind='run' and r.approved and r.revoked_at is null
      and a.project_slug=r.project_slug and a.body->>'traceRun'=r.source_key
      and r.body->'traceDetail'->>'artifactId'=a.source_key
      and r.body->'traceDetail'->>'sha256'=a.body->>'sha256'
      and explorer_private.public_release_record(target,r.id,r.batch_digest)
  )
$$;

revoke all on function explorer_private.open_public_collection(uuid),
  explorer_private.public_release_record(uuid,uuid,text),
  explorer_private.has_public_trace_owner(uuid,uuid) from public,anon,authenticated;
grant usage on schema explorer_private to anon;
grant execute on function explorer_private.open_public_collection(uuid),
  explorer_private.public_release_record(uuid,uuid,text),
  explorer_private.has_public_trace_owner(uuid,uuid) to anon;
grant select on public.collections,public.research_records,public.research_environment_runs to anon;

create policy public_collection_read on public.collections for select to anon
  using (explorer_private.open_public_collection(id));
create policy public_release_read on public.research_records for select to anon
  using (
    approved and revoked_at is null and explorer_private.public_release_record(collection_id,id,batch_digest)
    and (kind<>'artifact' or not body ? 'traceRun' or explorer_private.has_public_trace_owner(collection_id,id))
  );
create policy public_release_object_read on storage.objects for select to anon using (
  bucket_id='research-artifacts' and exists (
    select from public.research_records r
    where r.kind='artifact' and r.object_path=name and r.body->>'bucket'=bucket_id
  )
);
