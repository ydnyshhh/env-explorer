create schema if not exists explorer_private;
revoke all on schema explorer_private from public, anon, authenticated;

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,64}$'),
  name text not null,
  enabled boolean not null default false,
  expires_at timestamptz
);
create table explorer_private.members (
  collection_id uuid not null references public.collections(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  active boolean not null,
  expires_at timestamptz,
  primary key (collection_id,user_id)
);
create index members_identity on explorer_private.members(user_id,collection_id) where active;
create table explorer_private.access_audit (
  id bigint generated always as identity primary key,
  collection_id uuid not null references public.collections(id),
  user_id uuid not null,
  active boolean not null,
  expires_at timestamptz,
  changed_at timestamptz not null default now()
);
create table explorer_private.batches (
  collection_id uuid not null references public.collections(id),
  digest text not null check (digest ~ '^[a-f0-9]{64}$'),
  committed_at timestamptz,
  manifest jsonb not null check (jsonb_typeof(manifest)='object'),
  primary key(collection_id,digest)
);
create table public.research_records (
  id uuid primary key,
  collection_id uuid not null references public.collections(id),
  batch_digest text not null,
  kind text not null check(kind in ('project','environment','study','dataset','graph','task','run','event','artifact')),
  project_slug text not null check(project_slug in ('policy-shift','rewardhack-gym','synthetic-workspace-gym','offsec-gym')),
  source_key text not null check (length(source_key) between 1 and 200),
  revision text not null check(revision ~ '^[a-f0-9]{40}$'),
  classification text not null check(classification in ('public_documentation','approved_reviewer')),
  approved boolean not null default false,
  revoked_at timestamptz,
  body jsonb not null check(jsonb_typeof(body)='object' and pg_column_size(body)<=400000),
  summary_body jsonb generated always as(case when kind='task' then
    (body - 'prompt' - 'observation' - 'previews' - 'artifactIds') ||
    '{"prompt":"","observation":"","previews":[],"artifactIds":[]}'::jsonb
  end) stored,
  preview_count integer generated always as(case when kind='task' then jsonb_array_length(coalesce(body->'previews','[]'::jsonb)) end) stored,
  title text generated always as(coalesce(body->>'title','')) stored,
  environment_key text generated always as(body->>'environment') stored,
  family text generated always as(body->>'family') stored,
  version_label text generated always as(body->>'version') stored,
  status_label text generated always as(coalesce(body->>'qa',body->>'status')) stored,
  split text generated always as(body->>'split') stored,
  parent_key text generated always as(coalesce(body->>'run',body->>'study')) stored,
  task_key text generated always as(body->>'task') stored,
  sequence_no integer generated always as(case when kind='event' then (body->>'sequence')::integer end) stored,
  object_path text generated always as(case when kind='artifact' then body->>'objectPath' end) stored,
  foreign key(collection_id,batch_digest) references explorer_private.batches(collection_id,digest),
  unique(collection_id,id),
  check (kind not in ('task','run','event','artifact') or classification='approved_reviewer'),
  check (project_slug<>'offsec-gym' or kind not in ('task','artifact')),
  check (coalesce(body->>'project',body->>'slug','')=project_slug),
  check (coalesce(body->>'key',body->>'id',body->>'slug','')=source_key),
  check (kind<>'project' or coalesce(body->>'sha','')=revision),
  check (kind<>'artifact' or (
    coalesce(body->>'bucket','')='research-artifacts'
    and coalesce(body->>'objectPath','') ~ '^approved/[a-z0-9-]+/[a-f0-9]{64}/[a-f0-9]{64}\.(txt|csv|json|jsonl|gz|parquet)$'
  ))
);
create unique index records_active_identity on public.research_records(collection_id,kind,project_slug,source_key) where revoked_at is null;
create index records_page on public.research_records(collection_id,kind,source_key,id) where approved and revoked_at is null;
create index records_project on public.research_records(collection_id,kind,project_slug,source_key,id);
create index records_tasks on public.research_records(collection_id,environment_key,family,split,version_label,source_key) where kind='task';
create index records_parent on public.research_records(collection_id,kind,project_slug,parent_key,sequence_no,id);
create index records_run_task on public.research_records(collection_id,project_slug,task_key) where kind='run';
create index records_object on public.research_records(object_path) where kind='artifact';
create unique index event_position on public.research_records(collection_id,project_slug,parent_key,sequence_no) where kind='event' and revoked_at is null;
create table explorer_private.record_links (
  collection_id uuid not null,
  child_id uuid not null,
  parent_id uuid not null,
  relation text not null check (relation in ('project','environment','study','task','run','artifact')),
  primary key(collection_id,child_id,parent_id),
  foreign key(collection_id,child_id) references public.research_records(collection_id,id),
  foreign key(collection_id,parent_id) references public.research_records(collection_id,id),
  check(child_id<>parent_id)
);
create index links_parent on explorer_private.record_links(collection_id,parent_id);
create table explorer_private.batch_items (
  collection_id uuid not null,
  digest text not null,
  record_id uuid not null,
  primary key(collection_id,digest,record_id),
  foreign key(collection_id,digest) references explorer_private.batches(collection_id,digest),
  foreign key(collection_id,record_id) references public.research_records(collection_id,id)
);
create table explorer_private.record_audit (
  id bigint generated always as identity primary key,
  collection_id uuid not null,
  record_id uuid not null,
  revoked_at timestamptz not null default now(),
  foreign key(collection_id,record_id) references public.research_records(collection_id,id)
);

alter table public.collections enable row level security;
alter table public.research_records enable row level security;
revoke all on public.collections,public.research_records from public,anon,authenticated;
grant select on public.collections,public.research_records to authenticated;

create function explorer_private.has_membership(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from explorer_private.members m join public.collections c on c.id=m.collection_id
    where c.id=target and m.user_id=(select auth.uid()) and m.active and c.enabled
      and (m.expires_at is null or m.expires_at>now())
      and (c.expires_at is null or c.expires_at>now())
  )
$$;
create function explorer_private.live_batch(target uuid, batch text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from explorer_private.batches b
    where b.collection_id=target and b.digest=batch and b.committed_at is not null
      and explorer_private.has_membership(b.collection_id))
$$;
revoke all on function explorer_private.has_membership(uuid),explorer_private.live_batch(uuid,text) from public,anon;
grant usage on schema explorer_private to authenticated;
grant execute on function explorer_private.has_membership(uuid),explorer_private.live_batch(uuid,text) to authenticated;
create policy member_collections on public.collections for select to authenticated
  using (explorer_private.has_membership(id));
create policy approved_records on public.research_records for select to authenticated
  using (approved and revoked_at is null and explorer_private.live_batch(collection_id,batch_digest));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('research-artifacts','research-artifacts',false,20000000,array['application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy authorized_research_object on storage.objects for select to authenticated using (
  bucket_id='research-artifacts' and exists (
    select 1 from public.research_records r
    where r.kind='artifact' and r.object_path=name and r.body->>'bucket'=bucket_id
  )
);

create function public.explorer_publish(collection_slug text, manifest_digest text, manifest_body jsonb, payload jsonb)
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
 n integer;
begin
 if manifest_digest !~ '^[a-f0-9]{64}$' or jsonb_typeof(payload) is distinct from 'array'
    or jsonb_array_length(payload) not between 1 and 5000 or pg_column_size(payload)>14000000
    or manifest_body->>'collection' is distinct from collection_slug
    or manifest_body->>'schemaVersion' is distinct from '1.0' then
   raise exception 'Invalid batch';
 end if;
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
 for replacement in select key,value from jsonb_each_text(coalesce(nullif(manifest_body->'supersedes','null'::jsonb),'{}'::jsonb)) loop
   if replacement.value !~ '^[a-f0-9]{40}$' or not exists (
     select 1 from jsonb_array_elements(payload) p
     where p->>'kind'='project' and p->>'project'=replacement.key and p->>'revision'<>replacement.value
   ) or not exists (
     select 1 from public.research_records p where p.collection_id=target and p.kind='project'
       and p.project_slug=replacement.key and p.revision=replacement.value and p.approved and p.revoked_at is null
   ) then raise exception 'Active project revision to supersede is unavailable' using errcode='22023'; end if;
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
     insert into explorer_private.record_links values(target,target_id,source_id,ref.kind) on conflict do nothing;
   end loop;
   if rec->>'kind'='artifact' and not exists (
      select 1 from jsonb_array_elements(payload) owner_record
      where owner_record->>'project'=rec->>'project' and owner_record->>'kind' in ('task','dataset')
        and owner_record->'body'->'artifactIds' ? (rec->>'key')
   ) then raise exception 'Artifact owner unavailable'; end if;
 end loop;

 select count(*) into n from explorer_private.batch_items where collection_id=target and digest=manifest_digest;
 update explorer_private.batches set committed_at=now() where collection_id=target and digest=manifest_digest;
 return jsonb_build_object('batch',manifest_digest,'records',n,'reused',false);
end
$$;
create function public.explorer_verify(collection_slug text, manifest_digest text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('batch',b.digest,'records',count(r.id),'manifest',b.manifest,
    'items',coalesce(jsonb_agg(jsonb_build_object('id',r.id,'classification',r.classification,'kind',r.kind,'body',r.body)
      order by r.id) filter(where r.id is not null),'[]'::jsonb))
  from explorer_private.batches b join public.collections c on c.id=b.collection_id
  left join explorer_private.batch_items bi on bi.collection_id=b.collection_id and bi.digest=b.digest
  left join public.research_records r on r.id=bi.record_id
  where c.slug=collection_slug and b.digest=manifest_digest and b.committed_at is not null
  group by b.digest,b.manifest
$$;
create function public.explorer_membership(collection_slug text, reviewer_user uuid, enable_reviewer boolean, expiry timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 select id into strict target from public.collections where slug=collection_slug;
 if enable_reviewer and expiry is not null and expiry<=now() then raise exception 'Expiry is in the past'; end if;
 if enable_reviewer then
   insert into explorer_private.members values(target,reviewer_user,true,expiry)
   on conflict(collection_id,user_id) do update set active=true,expires_at=excluded.expires_at;
 else
   update explorer_private.members set active=false where collection_id=target and user_id=reviewer_user;
 end if;
 insert into explorer_private.access_audit(collection_id,user_id,active,expires_at) values(target,reviewer_user,enable_reviewer,expiry);
end
$$;

create function public.explorer_revoke_record(collection_slug text, record_uuid uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare target uuid; n integer;
begin
 select id into strict target from public.collections where slug=collection_slug;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target::text,0));
 with recursive affected(id) as (
   select r.id from public.research_records r where r.collection_id=target and r.id=record_uuid
   union
   select case when l.relation='artifact' then l.parent_id else l.child_id end
   from affected a join explorer_private.record_links l
     on l.collection_id=target and (
       (l.relation='artifact' and l.child_id=a.id) or (l.relation<>'artifact' and l.parent_id=a.id)
     )
 ), changed as (
   update public.research_records set revoked_at=now()
   where collection_id=target and id in(select id from affected) and revoked_at is null returning id
 )
 insert into explorer_private.record_audit(collection_id,record_id) select target,id from changed;
 get diagnostics n=row_count;
 return n;
end
$$;
revoke all on function public.explorer_publish(text,text,jsonb,jsonb),public.explorer_verify(text,text),public.explorer_membership(text,uuid,boolean,timestamptz),public.explorer_revoke_record(text,uuid) from public,anon,authenticated;
grant execute on function public.explorer_publish(text,text,jsonb,jsonb),public.explorer_verify(text,text),public.explorer_membership(text,uuid,boolean,timestamptz),public.explorer_revoke_record(text,uuid) to service_role;
