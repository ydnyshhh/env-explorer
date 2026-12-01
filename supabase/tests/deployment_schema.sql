-- Run as the database owner on the exact authorized project. No rows or credentials are returned.
begin read only;

do $readiness$
declare
  relation regclass;
  rpc regprocedure;
begin
  foreach relation in array array[
    to_regclass('public.collections'), to_regclass('public.research_records'), to_regclass('storage.objects')
  ] loop
    if relation is null or not exists (select from pg_class where oid=relation and relrowsecurity) then
      raise exception 'A required collection, records or Storage table is missing or has RLS disabled';
    end if;
  end loop;

  rpc := to_regprocedure('public.explorer_redeem_reviewer_link(text)');
  if rpc is null or not has_function_privilege('authenticated',rpc,'EXECUTE')
     or has_function_privilege('anon',rpc,'EXECUTE') then
    raise exception 'Reviewer link redemption privileges differ from the migration';
  end if;

  foreach relation in array array[
    to_regclass('public.collections'), to_regclass('public.research_records'), to_regclass('public.research_environment_runs')
  ] loop
    if relation is null or not has_table_privilege('authenticated',relation,'SELECT')
       or has_table_privilege('authenticated',relation,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege('authenticated',relation,'INSERT,UPDATE,REFERENCES')
       or not has_table_privilege('anon',relation,'SELECT')
       or has_table_privilege('anon',relation,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege('anon',relation,'INSERT,UPDATE,REFERENCES') then
      raise exception 'Unexpected ordinary reviewer or anonymous relation privileges';
    end if;
  end loop;
  if not exists (select from pg_class where oid=to_regclass('public.research_environment_runs')
                 and relkind='v' and 'security_invoker=true'=any(reloptions)) then
    raise exception 'The run view does not use the reviewer security context';
  end if;

  if not exists (select from pg_policies where schemaname='public' and tablename='collections'
                 and policyname='member_collections' and cmd='SELECT' and roles=array['authenticated'::name])
     or not exists (select from pg_policies where schemaname='public' and tablename='research_records'
                    and policyname='approved_records' and cmd='SELECT' and roles=array['authenticated'::name])
     or not exists (select from pg_policies where schemaname='storage' and tablename='objects'
                     and policyname='authorized_research_object' and cmd='SELECT' and roles=array['authenticated'::name])
     or not exists (select from pg_policies where schemaname='public' and tablename='collections'
                     and policyname='public_collection_read' and cmd='SELECT' and roles=array['anon'::name])
     or not exists (select from pg_policies where schemaname='public' and tablename='research_records'
                     and policyname='public_release_read' and cmd='SELECT' and roles=array['anon'::name])
     or not exists (select from pg_policies where schemaname='storage' and tablename='objects'
                     and policyname='public_release_object_read' and cmd='SELECT' and roles=array['anon'::name]) then
    raise exception 'The required collection, records or Storage read policy is absent';
  end if;
  if not exists (select from storage.buckets where id='research-artifacts' and not public
                 and file_size_limit=20000000 and allowed_mime_types=array['application/octet-stream']::text[]) then
    raise exception 'Research Storage bucket privacy or object limits differ from the migrations';
  end if;

  foreach rpc in array array[
    to_regprocedure('public.explorer_publish(text,text,jsonb,jsonb)'),
    to_regprocedure('public.explorer_verify(text,text)'),
    to_regprocedure('public.explorer_membership(text,uuid,boolean,timestamptz)'),
    to_regprocedure('public.explorer_revoke_record(text,uuid)')
  ] loop
    if rpc is null or not has_function_privilege('service_role',rpc,'EXECUTE')
       or has_function_privilege('anon',rpc,'EXECUTE') or has_function_privilege('authenticated',rpc,'EXECUTE') then
      raise exception 'An administrative Explorer routine is missing or has unexpected execute grants';
    end if;
  end loop;

  foreach relation in array array[
    to_regclass('explorer_private.members'), to_regclass('explorer_private.batches'),
    to_regclass('explorer_private.batch_items'), to_regclass('explorer_private.record_links'),
    to_regclass('explorer_private.record_audit'), to_regclass('explorer_private.access_audit'),
    to_regclass('explorer_private.review_snapshots'), to_regclass('explorer_private.review_artifact_receipts'),
    to_regclass('explorer_private.review_corrections'), to_regclass('explorer_private.reviewer_links'),
    to_regclass('explorer_private.reviewer_link_sessions'), to_regclass('explorer_private.public_record_grants')
  ] loop
    if relation is null or exists (
      select from (values ('anon'),('authenticated')) as roles(role_name)
      where has_table_privilege(role_name,relation,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         or has_any_column_privilege(role_name,relation,'SELECT,INSERT,UPDATE,REFERENCES')
    ) then
      raise exception 'A private Explorer relation is missing or has unexpected ordinary role grants';
    end if;
  end loop;

  if not exists (select from pg_attribute where attrelid='public.collections'::regclass
                 and attname='evidence_revision' and atttypid='bigint'::regtype and attnotnull and not attisdropped)
     or not exists (select from pg_attribute where attrelid='public.research_records'::regclass
                    and attname='trace_coverage' and attgenerated='s' and not attisdropped)
     or not exists (select from pg_trigger where tgrelid='explorer_private.batches'::regclass
                    and tgname='collection_revision_after_batch' and tgenabled in ('O','A'))
     or not exists (select from pg_trigger where tgrelid='explorer_private.record_audit'::regclass
                    and tgname='collection_revision_after_record_audit' and tgenabled in ('O','A')) then
    raise exception 'An expected evidence revision trigger or query column is unavailable';
  end if;
end
$readiness$;

select 'Explorer schema and privileges' as check_name, 'passed' as result;
rollback;
