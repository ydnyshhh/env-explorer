# Reviewer projection contract 1.0

The record schema is generated from the web Zod contracts with `pnpm --filter explorer-web exec tsx scripts/contracts.ts`. It describes the reviewed record payload. Python performs additional semantic checks for cross-record links, conditional metrics, paths and graph references. The export manifest binds the exact JSONL and blob bytes. A breaking field, identity or semantic change requires a new major contract. Unknown versions and unknown fields fail validation.
