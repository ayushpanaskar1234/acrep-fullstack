# ACREP PostgreSQL QA plan

Scope: the React pages, Express REST API, PostgreSQL persistence, simulated payments, and optional AI fallback. Run against a development database. The live suite creates uniquely tagged QA accounts and listings. The restricted runtime role cannot delete users, so these records remain identifiable by the printed QA tag. It never modifies demo rows.

| Area | Checks |
|---|---|
| Startup | Express health, database readiness, seven categories, frontend route availability |
| Authentication | Register, duplicate email, login, wrong password, missing/invalid JWT, profile read/update, inactive user, role spoofing |
| Authorization | Owner/Borrower/Both rules, ownership, non-admin rejection, admin summary and moderation, role demotion |
| Resources | Create/read/update/delete, mine, similar, availability, text/category/price/status/location filters, sorting, pagination |
| Geography | Haversine distance, location sort, inside/outside radius, invalid coordinates |
| Bookings | Validation, own resource restriction, future window, overlap including concurrent requests, approve/reject/cancel/complete, notifications, rollback consistency |
| Payments and reviews | Approval gate, borrower ownership, simulated payment, duplicate prevention, completed booking review gate, duplicate review |
| Social and moderation | Favourites, reports, notifications, reminder generation and idempotence, admin controls |
| Analytics | Dashboard metrics and numeric response types, demand by category/month/weekday/hour, utilization, forecast, recommendations with and without location, optional AI fallback |
| Frontend | Build and TypeScript checks; landing, auth, explore, map, listing, profile, bookings, checkout, payments, favourites, notifications, analytics, recommendations and admin pages |
| Integrity/security | Foreign keys, amount consistency, TLS validation, restricted runtime grants, no leaked password hashes or privileged flags |

`npm test` runs local logic tests. The live suite requires a separate Supabase test project with migrations 001–004: set `ACREP_LIVE_INTEGRATION=1`, `ACREP_TEST_DATABASE_URL` (restricted app role), and `ACREP_TEST_OWNER_DATABASE_URL` (owner role for test-only admin promotion), then run `npm run test:integration`. Both test URLs must identify the same test project, distinct from the development project. The suite starts its own local API against the test URL and stops it afterward. Test records remain tagged in the isolated project for owner-controlled cleanup. Keep both URLs out of version control and terminal output.
