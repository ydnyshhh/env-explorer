# Access model

Reviewer release 1.1 uses the same collection membership, committed-batch and record-approval rules. Its lineage is visible with the authorized record. The snapshot registry, logical artifact bindings and exact correction mappings are private. Corrections revoke prior rows in the same transaction and retain their bytes for owner verification. Active reviewer rows retain their original typed dependencies. Preparation runs offline and issues no membership or approval.

For private reviewer access, OAuth authenticates the GitHub-linked identity and the collection owner grants a verified Supabase user UUID. Membership, expiry, enabled collection state, row approval, absence of revocation and committed batch are checked on each authorized read.

The frontend uses only the Supabase project URL and publishable browser key. The SQL schema grants authenticated users SELECT on the two reviewed tables and RLS decides which rows they receive. Administrative functions are restricted to `service_role`. Internal memberships, audit receipts and staged batch metadata are outside the exposed schemas.

Storage is private. Its policy requires an exact bucket/path match to an approved artifact row visible through the same collection RLS. The browser downloads authenticated bytes, verifies length and SHA-256, and opens a short-lived browser object URL for the verified attachment. Signed URLs tested through Storage may remain usable until expiry. Previously downloaded copies persist.

Browser data requests are cancellable. Changing source or identity discards visible query results, and sign-out clears the Supabase local session. Collection membership is checked on focus, visibility changes, reconnection and at 30-second intervals while visible. The collection’s revision advances when a batch commits or a record retires. A revision change invalidates loaded records and cancels dependent trace requests while membership remains active. Disconnects or failed access checks clear the protected view until the app re-establishes access. The database applies revocation immediately to new reads.

Publication authority is separate from evidence QA. The owner approves the exact manifest digest. The CLI stages only approved bytes and verifies each file before a single transaction commits records and access relationships. Admin operations require explicit CLI confirmation.

Approved QA and reviewer kit indexes use dataset ownership and the same Storage checks. A kit member must match an independently approved row and its exact owner. The browser rechecks scope before saving and cancels in-flight assembly when its source is invalidated. The current terms apply to the verified files reviewers save. [Reviewer kits](reviewer-kits.md)

## Public release

The homepage can open an explicitly approved public release without a login, account or access token. The database checks public access independently of the frontend. Enabling the collection for public browsing and granting exact approved record IDs are separate steps. Committing or correcting a batch creates no public grants. Public Storage reads require a corresponding visible artifact record. A trace artifact also requires its public run owner. Disable public browsing to stop future public reads, or revoke an exact record through the publication workflow. Reviewers can retain any copies they have downloaded.
