# Research analysis

The experiment table applies search, project, evidence and report-date filters before sorting and pagination. Dated reports sort ahead of missing dates in both directions. The project and source key break date ties. Counts use the full filtered population. An out-of-range page returns to the last available page. Hosted queries use generated columns and indexes in migration `20261201000400_research_queries.sql`.

Task filters include native held-out split, seed, variant and a named dataset. Difficulty and profile filters apply within one scenario. Hosted dataset previews contain up to 25 selected IDs. Local previews can use the separately indexed membership list. Runs linked from a task paginate independently.

Execution state, termination, grade validity, task outcome, safety outcome and trace coverage are separate fields. The run browser filters known native values and explicitly separates unreported outcomes. Detailed replay covers eligible successful runs. Outcome counts belong to the named studies and cohorts. Local records and offline metadata carry source labels. Hosted reviewer records use the current collection’s authorization.

For a recorded PolicyShift comparison, select an authorized study and an exact task triplet, seed and world. Each variant requires exactly one recorded run. The project, group, environment, version, seed, evaluator, protocol, profile, model route and controlled configuration must match where required by the contract. Different profiles remain separate. The view shows the recorded score components, final dispositions and policy windows when present. Scripted local qualification remains separately labeled. Reviewer comparisons require authorized records for all variants.

Studies keep the original measurement, unit, numerator, denominator and missing reason. The browser chart pairs only measurements with compatible units and scope. Ordered token budgets use numeric axes. Sparse or unavailable measures remain in the exact table. CSV exports carry native values, source revisions and anchors, selected cohort labels and evidence context. Formula-like text is escaped.

The test suite includes 80 interleaved synthetic studies, missing values, repeated IDs in different projects, multiple pages, exact CSV values and compatible and incompatible comparison fixtures. The [database assertions](../supabase/tests/research_queries.sql) use synthetic records and roll back after exercising generated fields, paging and row-level authorization.
