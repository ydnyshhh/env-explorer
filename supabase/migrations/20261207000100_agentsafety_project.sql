alter table public.research_records
  drop constraint research_records_project_slug_check,
  add constraint research_records_project_slug_check
    check (project_slug in ('policy-shift', 'rewardhack-gym', 'synthetic-workspace-gym', 'offsec-gym', 'agentsafety-gym'));
