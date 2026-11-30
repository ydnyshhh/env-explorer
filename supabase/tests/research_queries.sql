-- Apply the repository migrations to a disposable database before this test.
begin;

insert into auth.users(id) values ('30000000-0000-4000-8000-000000000001');
insert into public.collections(id,slug,name,enabled) values
  ('30000000-0000-4000-8000-000000000002','toy-r3','Synthetic study ordering',true),
  ('30000000-0000-4000-8000-000000000003','toy-r3-hidden','Synthetic inaccessible collection',true);
insert into explorer_private.members(collection_id,user_id,active) values
  ('30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001',true);
insert into explorer_private.batches(collection_id,digest,committed_at,manifest)
  select id,repeat('e',64),now(),'{}'::jsonb from public.collections where slug in ('toy-r3','toy-r3-hidden');

insert into public.research_records(id,collection_id,batch_digest,kind,project_slug,source_key,revision,classification,approved,body)
select md5('r3-study-'||i)::uuid,'30000000-0000-4000-8000-000000000002',repeat('e',64),'study',fixture.project,fixture.source_key,
       repeat('a',40),'public_documentation',true,
       jsonb_build_object('project',fixture.project,'id',fixture.source_key,'title','Synthetic study '||i,
         'evidence',case when i%3=0 then 'Scripted fixture' else 'Public aggregate' end,
         'date',case when i%5=0 then null else '2026-01-'||lpad((i%10+1)::text,2,'0') end)
from generate_series(0,79) i cross join lateral (
  select case when i%2=0 then 'policy-shift' else 'synthetic-workspace-gym' end as project,
         'study-'||lpad((i/2)::text,2,'0') as source_key
) fixture;

insert into public.research_records(id,collection_id,batch_digest,kind,project_slug,source_key,revision,classification,approved,body)
values
  ('30000000-0000-4000-8000-000000000011','30000000-0000-4000-8000-000000000002',repeat('e',64),'task','policy-shift','toy-held-out',repeat('a',40),'approved_reviewer',true,
   '{"project":"policy-shift","id":"toy-held-out","environment":"toy-environment","family":"reports","title":"Held-out task","split":"heldout","seed":0,"profile":"small"}'),
  ('30000000-0000-4000-8000-000000000012','30000000-0000-4000-8000-000000000002',repeat('e',64),'run','policy-shift','toy-run',repeat('a',40),'approved_reviewer',true,
   '{"project":"policy-shift","id":"toy-run","task":"toy-held-out","study":"study-00","title":"Graded task outcome","validGrade":true,"taskSuccess":false,"completeness":"unavailable","modelRoute":"toy-route","termination":"submitted","seed":0,"profile":"small","comparison":{"world":"toy-world","configuration":"toy-configuration","kind":"recorded"}}'),
  ('30000000-0000-4000-8000-000000000013','30000000-0000-4000-8000-000000000002',repeat('e',64),'run','policy-shift','toy-unreported',repeat('a',40),'approved_reviewer',true,
   '{"project":"policy-shift","id":"toy-unreported","task":"toy-held-out","study":"study-00","title":"Unreported grade","validGrade":null,"completeness":"unavailable"}'),
  ('30000000-0000-4000-8000-000000000014','30000000-0000-4000-8000-000000000003',repeat('e',64),'run','policy-shift','toy-run',repeat('a',40),'approved_reviewer',true,
   '{"project":"policy-shift","id":"toy-run","task":"toy-held-out","study":"study-00","title":"Hidden collection","validGrade":true,"taskSuccess":true,"completeness":"unavailable","modelRoute":"toy-route"}');

set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000001',true);

do $$
declare
  pages text[];
  expected integer;
begin
  if (select count(*) from public.research_records where kind='study' and evidence_label='Public aggregate')<>53
  then raise exception 'Evidence filtering must precede pagination'; end if;
  if (select count(*) from public.research_records where kind='study' and date_available and report_date>='2026-01-07')<>32
  then raise exception 'Date filtering is inconsistent'; end if;
  select array_agg(key) into pages from (
    select project_slug||'/'||stable_source_key as key
    from public.research_records
    where kind='study' and evidence_label='Public aggregate'
    order by report_date desc nulls last,project_slug,stable_source_key
    limit 25 offset 25
  ) page;
  if cardinality(pages)<>25 or (select count(distinct value) from unnest(pages) value)<>25
  then raise exception 'Page has duplicate study identities'; end if;
  select count(*) into expected from public.research_records where kind='study' and evidence_label='Public aggregate' and date_available;
  if exists (
    select from (
      select report_date from public.research_records where kind='study' and evidence_label='Public aggregate'
      order by report_date asc nulls last,project_slug,stable_source_key offset expected
    ) tail where report_date is not null
  ) then raise exception 'Missing report dates must remain last in ascending order'; end if;
  if (select count(*) from public.research_records where kind='task' and split='heldout' and seed_label='0' and profile_label='small')<>1
  then raise exception 'Held-out seed and profile are not queryable'; end if;
  if (select count(*) from public.research_environment_runs where environment_key='toy-environment'
      and model_route='toy-route' and termination_label='submitted' and seed_label='0' and profile_label='small' and grade_valid and not task_success
      and comparison_kind='recorded' and comparison_world='toy-world' and trace_coverage='unavailable')<>1
    or (select count(*) from public.research_environment_runs where grade_valid is null and task_success is null)<>1
    or (select count(*) from public.research_environment_runs)<>2
    or (select count(*) from public.research_records where source_key='toy-run')<>1
  then raise exception 'Run search must preserve grade, outcome and collection scope'; end if;
end
$$;
rollback;
