alter table public.collections
  add column evidence_revision bigint not null default 0 check (evidence_revision >= 0);

create function explorer_private.advance_revision_on_committed_batch()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.committed_at is not null and (tg_op='INSERT' or old.committed_at is distinct from new.committed_at) then
    update public.collections set evidence_revision=evidence_revision+1 where id=new.collection_id;
  end if;
  return null;
end
$$;

create function explorer_private.advance_revision_on_record_audit()
returns trigger language plpgsql set search_path='' as $$
begin
  update public.collections set evidence_revision=evidence_revision+1
  where id in (select collection_id from retired_records);
  return null;
end
$$;

revoke all on function explorer_private.advance_revision_on_committed_batch(),
  explorer_private.advance_revision_on_record_audit() from public,anon,authenticated;

create trigger collection_revision_after_batch
  after insert or update of committed_at on explorer_private.batches
  for each row execute function explorer_private.advance_revision_on_committed_batch();

create trigger collection_revision_after_record_audit
  after insert on explorer_private.record_audit referencing new table as retired_records
  for each statement execute function explorer_private.advance_revision_on_record_audit();
