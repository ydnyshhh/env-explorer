# Reviewer guide

Open the owner-provided collection URL and sign in with your approved GitHub identity. Contact the collection owner if access is denied.

Use **Research index** to browse the four projects. **Environments** groups scenarios by family and version. Open a scenario to see its research motivation, contents, workflow, expected output and scoring method. The evidence panel links to task samples and recorded runs attached to that scenario.

Use **Capabilities** to compare the projects available in your current source. Select a cell for its implementation scope, limitations and pinned source references. Use **Differences only** to compare two or more verified classifications. An unverified claim indicates a gap in the source audit. Classification describes the documented environment design and carries no estimate of model performance. The technical characteristics table describes runtime, inputs, actions, scoring and integration surfaces in plain language.

Use **Internals** to choose a project overview, a Synthetic Workspace Gym family or an individual scenario. Select a component to see its inputs, outputs, validation check and pinned source reference. Playback starts paused. The list view presents the same selectable components.

Use **Datasets** to browse documented data and available task rows. Search a dataset by title, task ID or family, open a row to read its instructions and initial observation, and follow **Open full task** for available workspace files, linked runs and source receipts.

On a task, choose **Explore task anatomy**. The five stages explain the documented lifecycle and identify what the current task or run actually records. Pick an exact linked run to inspect its recorded disposition and grades. Replay stays on the existing run page and appears where detailed traces are available. Initial workspace previews are scoped to the visible files already present in the task projection. The final-state stage presents the expected submission and any explicit disposition or source submission status. Final artifact contents and before-and-after snapshots are unavailable in the current projection. File comparison requires separately approved workspace snapshots with explicit before and after roles, verified digests, and ownership tied to the same run. Offline metadata lives in browser memory and must be reopened after a reload.

Use **Experiments** for methods, reported measurements, populations and study limitations. OffSecGym's **Samples** shows documented synthetic fixtures. Its **Runs** and measurements dataset show study cohorts and their reported results. Task-level records and downloads depend on the collection's approved evidence.

Use **Quality reports** from a project, environment, dataset or task. Select a check to see the method, status, population and pinned sources. Dataset coverage shows the declared membership and visible selection alongside the documented population. When the dataset has an approved QA report, select it to inspect its exact check records.

**Sample kits** lists the package indexes available in your active source. In a reviewer collection, inspect the file list and choose an individual file or the full verified ZIP. The **Reproduce locally** guide describes safe documented steps or historical evidence inspection. The CLI command for checking a saved archive is in the kit guide. [Verify a kit](reviewer-kits.md#pack-and-verify)
