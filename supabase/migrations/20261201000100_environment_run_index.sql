create view public.research_environment_runs
with (security_invoker = true) as
select run.id, run.collection_id, run.kind, run.project_slug, run.source_key,
       run.body, run.title, task.environment_key, task.family, task.split,
       run.parent_key, run.task_key, task.version_label, run.status_label, run.sequence_no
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

revoke all on public.research_environment_runs from public, anon, authenticated;
grant select on public.research_environment_runs to authenticated;
