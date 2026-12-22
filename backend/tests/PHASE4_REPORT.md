# ACREP Phase 4 implementation and verification

Run date: 2026-12-21. Scope: targeted security, reliability, frontend validation, and QA isolation after PostgreSQL migration. The earlier QA findings are recorded in `QA_REPORT.md`; its Phase 3 results are historical and are not presented as Phase 4 results.

## Changes made

- Prepared `sql/postgres/migrations/004_runtime_user_privileges.sql` for owner review. It replaces table-wide `users` INSERT/UPDATE grants with column grants needed by registration, profile, status administration, and opt-in demo seed. The statements run in one transaction. **It has not been executed against Supabase.**
- Added `.gitignore` coverage for local environments, certificates, keys, dumps, dependencies, builds, and logs.
- Added Helmet, bounded API and auth rate limits, explicit CORS origins, proxy-hop validation, weak-JWT-secret rejection, HS256 verification, 72-byte password limits, and safer error logging.
- Made resource deletion lock the resource and check active bookings in the same transaction. Approval now checks resource availability and moderation state. Reminder marking and notification insertion now commit together.
- Aligned registration form optional fields with the API and split frontend pages into lazy-loaded route chunks.
- Changed live integration tests to require a separate Supabase test project, use its restricted runtime role for the API, and use its owner role only to promote and restore a tagged test admin. The test now asserts that the runtime role cannot update `users.role`.
- Updated README, `.env.example`, and the QA plan for these settings and test boundaries. The populated `.env` was not changed.

## Actual execution

| Check | Result |
|---|---|
| Backend `npm test` | 11/11 passed |
| Frontend `npm run typecheck` | Passed |
| Frontend `npm run build` | Passed; main JS 190.64 kB (61.43 kB gzip), down from 808.74 kB (232.01 kB gzip) before route splitting |
| Edited backend/test JavaScript syntax checks | Passed |
| Fresh local API security smoke | Passed: headers, CORS rejection, 413 body limit, 429 auth limit |
| Fresh local API endpoints | `/api/health` true, `/api/ready` true, `/api/categories` seven items |
| Read-only development database audit | Passed integrity counts; TLS encrypted and certificate authorized |
| Phase 4 live integration suite | Not executed: no isolated test-project URLs configured. The opt-in guard refused an unconfigured invocation before writes. |

Read-only audit counts: four demo users, ten demo resources, four tagged QA users, zero QA admins, zero own-resource bookings, zero invalid payments or reviews, zero overlapping active booking pairs, and zero duplicate active payments. The runtime role currently has no category INSERT, user DELETE, or schema CREATE privilege, but **does have `users.role` UPDATE privilege** because migration 004 is pending.

The second smoke attempt against the previously used API process returned 429 at the body-size step due to its earlier auth requests. The fresh-process run passed all assertions. The rate limiter uses process memory, so production deployments with multiple API instances need a shared store or gateway enforcement.

## Remaining work and decisions

1. **High — database privilege:** Database owner must review and apply migration 004 to the development Supabase project, then verify `has_column_privilege('acrep_app','acrep.users','role','UPDATE')` is false and exercise registration, profile, and admin status flows. No live privilege change was authorized in this phase.
2. **Medium — isolated regression:** Provision a separate Supabase test project with migrations 001–004, restricted app and owner URLs, then run `npm run test:integration`. The altered resource-deletion, booking-approval, and reminder flows have passed syntax/build checks but not fresh live workflow tests.
3. **Medium — historical cascade behavior:** Resource deletion still follows existing foreign-key cascades when there are no active bookings; historical bookings, payments, and reviews may be deleted with it. A retention rule or soft-delete policy requires a product decision before changing business behavior.
4. **Medium — existing QA data:** Four QA users and associated test records remain in development. Preview IDs with the README query. Only a database owner should remove reviewed records; this phase made no shared-data deletions.
5. **Low — current form origin:** The populated local `.env` allows only the configured origin. `.env.example` documents both localhost and 127.0.0.1; add the second origin locally if that frontend URL is used.

No database tables, demo data, frontend design, or live credentials were changed. No commit or push was made.
