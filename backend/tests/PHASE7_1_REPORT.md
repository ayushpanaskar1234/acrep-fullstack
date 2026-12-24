# ACREP Phase 7.1: database cleanup and pre-deployment verification

Status: **manual cleanup confirmed by the user; post-cleanup verification passed**. No destructive or privileged SQL was executed by the assistant. No commit, push, or deployment was performed. No credentials or connection strings appear here.

## Read-only preview and safety review

The user ran `backend/sql/postgres/manual/phase7_qa_cleanup_preview.sql` in the Supabase SQL Editor. The screenshot showed one result row but clipped the JSON cell. The assistant then ran the same SELECT through the project's restricted, TLS-verified connection and inspected the complete result without printing email addresses or secrets.

- Four exact Phase 5 test accounts: IDs **14–17**, expected display names and Owner/Borrower account types, `role=user`, `is_demo=false`, active, with tagged `phase5…@acrep.test` email identifiers. Each has zero owned resources, borrowed bookings, payments, reviews, favourites, and reports.
- Exactly **16** notifications belong to those users: six for 14, four for 15, three for 16, three for 17. All messages contain the expected Phase 5 or test-resource text. Their exact ID/user pairs and links were inspected. No other users' notifications are selected.
- Exactly one QA review artifact: review **13**, booking **39**, demo resource **11** (“Compact power drill”), reviewer/borrower **10**, rating **5**, status Completed, comment exactly “QA review.” The review row and rating must be preserved; only its comment may be corrected.
- Schema inspection found `ON DELETE CASCADE` foreign keys from users into resources, bookings, payments, reviews, notifications, favourites, and reports, with further cascades from resources/bookings. This makes exact linked-row guards essential. The cleanup script checks all direct user links; any resource owned by a target user also blocks deletion, preventing cascades through that resource.
- The manual script now locks the four user rows before checking and deleting, targets the 16 notification **ID/user pairs** exactly, checks account names/types/flags and QA email fingerprints, checks the review's booking/resource identity, and verifies affected row counts. Any failed guard aborts the single transaction. The separate `qa_review_comment.sql` must not also be run if the combined Phase 7.1 script succeeds.
- A read-only SELECT using the final script's exact identity predicates returned **4 users, 16 notifications, 1 review**. The destructive transaction itself was **not executed**.

## Pre-cleanup baseline

`node tests/phase7.audit.mjs` returned: **13 users, 11 resources, 42 bookings, 37 payments, 13 reviews, 31 notifications**. It found zero self-bookings, invalid payment payer/amount pairs, invalid review relationships, duplicate payment groups, or active overlapping booking pairs. Runtime role `acrep_app` had no `users.role` INSERT/UPDATE, no user DELETE, and no schema CREATE privilege. The connection was encrypted with an authorized server certificate. Cleanup indicators were four Phase 5 accounts, 16 notifications, and one QA review comment.

## Repository and deployment checks before cleanup

The existing Git remote and Phase 7 deployment preparation were retained. A current filename/history scan found zero tracked sensitive files (excluding sanitized `.env.example` files) and zero likely secret lines in the existing commit patch. `backend/.env`, `frontend/.env`, and the local CA are ignored. A pattern scan of 106 active source/config/documentation/SQL files found zero potential key or credential-URL files, and no untracked build, dependency, log, or temporary artifacts were found. These pattern scans do not prove that every possible secret is absent. The working tree contains earlier uncommitted Phase 5/6/7 work and must be reviewed before any future commit.

`frontend/vercel.json` has the expected SPA rewrite, `frontend` builds with `vite build`, and `backend` starts with `node src/index.js`. The README documents Node 20+, Render `PORT`, explicit HTTPS `CORS_ORIGIN`, verified Supabase CA via `DB_SSL_CA_BASE64`, backend-only Gemini settings, and `/api/health` plus `/api/ready`. A deployed Vercel/Render configuration has not been tested. Render proxy hop configuration, cross-instance rate limiting, monitoring, backup recovery, and staging remain deployment blockers.

## Post-cleanup results

The user confirmed running the owner-only guarded SQL in the Supabase SQL Editor. The assistant then used read-only queries and API checks to verify the actual outcome. Exact account IDs 14–17 and their notifications are absent. Four original demo login accounts and resources 1–11 remain. Review 13 remains with booking 39, resource 11, reviewer 10 and rating 5; only its comment is the approved replacement. The earlier `qa_review_comment.sql` was not run separately.

| Verification | Actual result |
| --- | --- |
| Database counts | **PASS**: 9 users, 11 resources, 42 bookings, 37 payments, 13 reviews, 15 notifications. Compared with the pre-cleanup baseline, only four users and 16 notifications were removed; all resource, booking, payment and review counts stayed the same. |
| Integrity and restricted role | **PASS**: zero self-bookings, invalid payment payer/amount pairs, invalid review relationships, duplicate payment groups and active overlapping booking pairs in the queried data. `acrep_app` still cannot insert/update `users.role`, delete users, or create objects in `acrep`. |
| TLS | **PASS**: PostgreSQL connection encrypted and server certificate authorized. |
| API health/readiness/listings | **PASS** through `node tests/phase7.regression.mjs`: `/api/health` and `/api/ready` succeeded; seven categories, resource list/detail/search, and 11 preserved listings were verified by the database audit. |
| Login and protected APIs | **PASS**: original demo-owner login succeeded; profile, dashboard, owner bookings, payments, notifications, recommendations and demand endpoints responded. The separate security smoke passed CORS, headers, JSON body limit and auth rate limiting. |
| Live Gemini | **PASS** with existing private backend settings. Synthetic EV-charger query returned validated filters with `source: external-ai`; synthetic drill description returned `source: external-ai` (103 characters); recommendation interpretation returned `external-ai` while ranking remained `local-scoring`, with six results. No key, token or connection URL was printed. |
| Phase 6 API regression | **PASS**: three natural-language examples, pricing, description, role and validation cases, recommendations and demand. The description source was `external-ai`; local ranking was retained. |
| Backend unit tests | **PASS 19/19**, zero failures. |
| Frontend TypeScript | **PASS**, `npm run typecheck`. |
| Frontend production build | **PASS**, `npm run build` with Vite 6.4.6. Main entry 215.18 kB / 69.91 kB gzip; chart chunk 396.34 / 108.98. |
| Dependency audits | **PASS**, `npm audit --audit-level=low` reported zero vulnerabilities for backend and frontend. |

Provider-failure, timeout, malformed-response and fallback cases are covered by mocked backend unit tests. The live run verified successful Gemini responses; it did not induce a real provider outage. The API regression is read-only against application records, although it sends synthetic AI requests and malformed login attempts to exercise the limits.

## Final repository and deployment review

The frontend's React Router dependency requires Node 20+. The README already said so; Phase 7.1 added `"engines": { "node": ">=20" }` to both package manifests and synchronized both lockfiles offline. Both manifests and lockfile roots now agree. No application behavior or UI was changed.

Final scans found zero tracked sensitive filenames in Git/history, zero likely secret lines in the existing commit patch, zero potential key or credential-URL files among 107 active source/config/documentation/SQL files, and zero matching credential patterns in the built frontend JavaScript. Local `.env` files and the CA remain ignored. There were zero untracked build, dependency, log or temporary artifacts; `git diff --check` exited 0. These are pattern-based scans, not a guarantee against every possible disclosure. The working tree still contains 60 modified or untracked entries from Phases 5–7.1 and needs a deliberate review before any future commit or push.

Deployment files remain local: Vercel's SPA rewrite is present; Render uses `npm ci`, `npm start`, `PORT`, `/api/health` and separate `/api/ready` checks; secrets stay backend-only; database TLS verification remains enabled. No live Vercel/Render deployment has been tested. Remaining blockers for public production are an isolated staging database and deployed end-to-end tests, confirmed Render proxy settings and cross-instance rate limiting, monitoring and backup recovery rehearsal, location-permission and other browser-engine checks, and a formal accessibility audit. Payments remain simulated and demonstration data remains labelled.

## Files changed in Phase 7.1

- `backend/sql/postgres/manual/phase7_qa_cleanup_preview.sql`: one-result read-only preview with account links, notification IDs/messages and exact review details.
- `backend/sql/postgres/manual/phase7_qa_cleanup.sql`: locked, exact-ID, row-count-guarded manual owner transaction. The user executed it in Supabase; the assistant did not.
- `backend/tests/phase6_1.live.mjs`: require an actual external AI source for search and description; avoid printing provider-generated description text.
- `backend/tests/phase7.regression.mjs`: optionally include the live Gemini check when `ACREP_LIVE_AI_TEST=1`.
- `backend/package.json`, `backend/package-lock.json`, `frontend/package.json`, `frontend/package-lock.json`: explicit Node 20+ deployment requirement.
- This report.
