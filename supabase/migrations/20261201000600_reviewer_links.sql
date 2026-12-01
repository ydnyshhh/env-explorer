create table explorer_private.reviewer_links (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id),
  token_sha256 bytea not null unique check (octet_length(token_sha256)=32),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table explorer_private.reviewer_link_sessions (
  link_id uuid not null references explorer_private.reviewer_links(id),
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (link_id,session_id)
);
create index reviewer_link_session_identity
  on explorer_private.reviewer_link_sessions(user_id,session_id);

revoke all on explorer_private.reviewer_links,explorer_private.reviewer_link_sessions
  from public,anon,authenticated;

create or replace function explorer_private.has_membership(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from public.collections c
    where c.id=target and c.enabled and (c.expires_at is null or c.expires_at>now())
      and (
        exists (
          select from explorer_private.members m
          where m.collection_id=c.id and m.user_id=(select auth.uid()) and m.active
            and (m.expires_at is null or m.expires_at>now())
        )
        or exists (
          select from explorer_private.reviewer_link_sessions s
          join explorer_private.reviewer_links l on l.id=s.link_id
          where l.collection_id=c.id and l.revoked_at is null and l.expires_at>now()
            and s.user_id=(select auth.uid())
            and s.session_id=(select nullif(auth.jwt()->>'session_id','')::uuid)
        )
      )
  )
$$;

create function public.explorer_redeem_reviewer_link(link_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  reviewer uuid := auth.uid();
  browser_session uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  matched_link uuid;
begin
  if reviewer is null or browser_session is null or link_token is null
    or length(link_token)<>64 or link_token !~ '^[a-f0-9]{64}$'
  then return false; end if;

  select l.id into matched_link
  from explorer_private.reviewer_links l join public.collections c on c.id=l.collection_id
  where l.token_sha256=sha256(convert_to(link_token,'UTF8'))
    and l.revoked_at is null and l.expires_at>now()
    and c.slug='arim-labs' and c.enabled and (c.expires_at is null or c.expires_at>now());
  if not found then return false; end if;

  insert into explorer_private.reviewer_link_sessions(link_id,session_id,user_id)
  values(matched_link,browser_session,reviewer)
  on conflict(link_id,session_id) do nothing;
  return true;
end
$$;

revoke all on function public.explorer_redeem_reviewer_link(text) from public,anon,authenticated;
grant execute on function public.explorer_redeem_reviewer_link(text) to authenticated;
