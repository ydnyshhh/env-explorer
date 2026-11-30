# Architecture

Next.js exports a static App Router shell for Cloudflare Pages. Project slugs are finite. Arbitrary record IDs and filters use query strings. Hosted reads go from the browser to Supabase with the current session and explicit collection. The local build bundles reviewed public summaries. Owner-approved offline files are opened directly by the browser and held in memory.

Python imports public metadata from confirmed Git revisions. Reviewer projections pass a versioned contract and must be explicitly approved against the digest of the exact batch. The database grants access to approved projections after a transactional publication. The browser does no ingestion or environment execution.

Architecture playback uses a small custom SVG with a synchronized component list. The graph models documented relationships and keeps the conceptual walkthrough independent of the recorded run timeline.

See [data model](data-model.md), [access model](access-model.md) and [deployment](deployment.md).
