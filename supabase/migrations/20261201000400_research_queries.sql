alter table public.research_records
  add column stable_source_key text collate "C" generated always as (source_key) stored,
  add column title_order text collate "C" generated always as (coalesce(body->>'title','')) stored,
  add column evidence_label text generated always as (case when kind='study' then body->>'evidence' end) stored,
  add column report_date text collate "C" generated always as (case when kind='study' then body->>'date' end) stored,
  add column date_available boolean generated always as (kind='study' and body->>'date' is not null) stored,
  add column task_group text generated always as (case when kind='task' then body->>'group' end) stored,
  add column seed_label text generated always as (case when kind in ('task','run') then body->>'seed' end) stored,
  add column difficulty_label text generated always as (case when kind='task' then body->>'difficulty' end) stored,
  add column profile_label text generated always as (case when kind in ('task','run') then body->>'profile' end) stored,
  add column variant_label text generated always as (case when kind='task' then body->>'variant' end) stored,
  add column model_route text generated always as (case when kind='run' then body->>'modelRoute' end) stored,
  add column termination_label text generated always as (case when kind='run' then body->>'termination' end) stored,
  add column grade_valid boolean generated always as (
    case when kind='run' and jsonb_typeof(body->'validGrade')='boolean' then (body->>'validGrade')::boolean end
  ) stored,
  add column trace_coverage text generated always as (case when kind='run' then body->>'completeness' end) stored,
  add column task_success boolean generated always as (
    case when kind='run' and jsonb_typeof(body->'taskSuccess')='boolean' then (body->>'taskSuccess')::boolean end
  ) stored,
  add column comparison_world text generated always as (case when kind='run' then body#>>'{comparison,world}' end) stored,
  add column comparison_kind text generated always as (case when kind='run' then body#>>'{comparison,kind}' end) stored,
  add column comparison_configuration text generated always as (case when kind='run' then body#>>'{comparison,configuration}' end) stored;

create index studies_report_date on public.research_records(collection_id,report_date desc nulls last,project_slug,stable_source_key)
  where kind='study' and approved and revoked_at is null;
create index studies_evidence_date on public.research_records(collection_id,evidence_label,report_date desc nulls last,project_slug,stable_source_key)
  where kind='study' and approved and revoked_at is null;
create index tasks_seed on public.research_records(collection_id,project_slug,environment_key,seed_label)
  where kind='task' and approved and revoked_at is null;
create index tasks_profile on public.research_records(collection_id,project_slug,environment_key,profile_label,difficulty_label)
  where kind='task' and approved and revoked_at is null;
create index tasks_variants on public.research_records(collection_id,project_slug,task_group,variant_label)
  where kind='task' and approved and revoked_at is null;
create index runs_model_route on public.research_records(collection_id,model_route)
  where kind='run' and approved and revoked_at is null;
create index runs_termination on public.research_records(collection_id,termination_label)
  where kind='run' and approved and revoked_at is null;
create index runs_grade_valid on public.research_records(collection_id,grade_valid)
  where kind='run' and approved and revoked_at is null;
create index runs_trace_coverage on public.research_records(collection_id,trace_coverage)
  where kind='run' and approved and revoked_at is null;
create index runs_task_success on public.research_records(collection_id,task_success)
  where kind='run' and approved and revoked_at is null;
create index runs_matched_condition on public.research_records(collection_id,project_slug,parent_key,task_key,comparison_world,comparison_kind,comparison_configuration)
  where kind='run' and approved and revoked_at is null;

create or replace view public.research_environment_runs
with (security_invoker = true) as
select run.id, run.collection_id, run.kind, run.project_slug, run.source_key,
       run.body, run.title, task.environment_key, task.family, task.split,
       run.parent_key, run.task_key, task.version_label, run.status_label, run.sequence_no,
       run.stable_source_key, run.title_order, run.evidence_label, run.report_date, run.date_available,
       run.task_group, run.seed_label, run.difficulty_label, run.profile_label, run.variant_label,
       run.model_route, run.termination_label, run.grade_valid, run.trace_coverage, run.task_success,
       run.comparison_world, run.comparison_kind, run.comparison_configuration
from public.research_records run
join public.research_records task
  on task.collection_id = run.collection_id
 and task.project_slug = run.project_slug
 and task.source_key = run.task_key
 and task.kind = 'task'
 and task.approved
 and task.revoked_at is null
where run.kind = 'run'
  and run.approved
  and run.revoked_at is null;
