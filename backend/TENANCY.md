# Multi-school data separation (Phase 3)

Deploying this code changes nothing by itself. Everything is behind `TENANCY_ENABLED`
(default off). Existing records are never deleted or rewritten except for one new
`school` tag added by the backfill script.

## Rollout (in order)
1. Take a full backup (Backup page) and note it somewhere safe.
2. Deploy. Create the owner and register the school if not done:
   `node scripts/seedFirstSchool.js --apply` (school code TVSM).
3. Dry run: `node scripts/tenancyBackfill.js` – prints counts, writes nothing.
4. Apply: `node scripts/tenancyBackfill.js --apply` – adds `school` to every record
   that lacks it, then verifies totals are unchanged.
5. `node scripts/tenancyIndexes.js --apply` – adds per-school uniqueness (session name,
   employee id, exam subject). Keeps the old indexes. `--drop-old` removes them later,
   once a second school actually exists.
6. Set `TENANCY_ENABLED=true` on the server and restart. To go back, remove it: the app
   returns to the previous behaviour immediately.
7. Optional, later: `TENANCY_STRICT=true` once step 4 is verified. Until then, untagged
   records are still treated as the default school's, so nothing can disappear.

## How it works
- Every school-owned model uses `models/plugins/tenantScope.js`: reads, updates, deletes,
  counts and aggregates are limited to the request's school; new records are stamped with
  it; a request payload can never choose or change a record's school.
- The request's school comes from the logged-in user (`user.school`, default school if
  untagged), external API key, or management link (`middlewares/tenant.middleware.js`).
- A suspended school is refused (403).

## Known gaps (later phases)
- Login screens (account list, login) are still not school-specific: Phase 5.
- Creating a school's own admin and users from the owner panel: after Phase 5.
