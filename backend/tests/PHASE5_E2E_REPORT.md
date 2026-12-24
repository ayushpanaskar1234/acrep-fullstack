# ACREP Phase 5 end-to-end test report

Run date: 2026-12-22. Target: the existing local Vite frontend on `localhost:5173`, Express API on `localhost:5000`, and the configured development Supabase PostgreSQL database. The user explicitly approved uniquely tagged write records because no isolated test project was configured. Existing demo records were not edited or deleted. No secrets, connection URLs, or test passwords are included here.

## Environment and automated checks

- Inspected `README.md`, Phase 4 and Phase 5 reports, the existing unit and live integration suites, routes, and frontend pages. The Phase 4 and earlier QA reports are historical evidence, not results of this run.
- Checked ports before starting anything. A first local port check incorrectly reported both ports stopped; starting duplicate dev commands then encountered `EADDRINUSE` on 5000 and Vite selected 5174. Both duplicate commands were stopped. An elevated local check confirmed the original processes already listening on 5000 and 5173. The original processes remained running after testing.
- `npm test` in `backend`: **PASS, 11/11** unit tests.
- `npm run typecheck` in `frontend`: **PASS**.
- `npm run build` in `frontend`: **PASS**, Vite 5.4.21; entry JavaScript 196.65 kB (63.06 kB gzip), CSS 40.56 kB (11.77 kB gzip).
- `node tests/phase5.readonly.mjs`: **PASS** for health, readiness, seven categories, resource list/detail/search, existing demo login, authenticated profile/dashboard/bookings/payments/notifications/recommendations/demand, security headers, and CORS.
- `node tests/phase5.e2e.mjs` with explicit `ACREP_DEV_E2E=1`: **PASS, 10/10 groups**. The script generates a fresh password without printing it, tags its records, refuses production mode, and deletes only its own resource after the active-booking check.
- `/api/health`, `/api/ready`, `/api/resources`, and the frontend root returned HTTP 200 at the end of the run. The database client socket was encrypted and its certificate was authorized. TLS verification remained enabled. The pooler's `pg_stat_ssl` row did not describe the client-to-pooler TLS hop; the client socket was checked directly.

## Ten functional tests

| Test | Status | Actual browser and API evidence |
|---|---|---|
| 1. Landing page | **PASS** | Browser rendered redesigned navigation, API categories, three recent listings, category illustrations, calls to action, and simulated-payment disclosure. All observed images loaded; no horizontal overflow at 375, 768, or 1440 px. No browser console errors were captured. |
| 2. Registration and login | **PASS** | API registered tagged Owner and Borrower accounts, rejected role spoofing, malformed registration, duplicate email, bad credentials, missing/invalid JWT, and non-admin access. Browser registered Owner and Borrower accounts, showed the owner/borrower-specific navigation, retained the owner session after reload, showed invalid-login feedback, accepted valid login, and logged out. |
| 3. Explore and filters | **PASS** | Browser keyword search returned one drill, combined category and maximum-price controls were exercised, a nonsense term showed the zero-results state, and Clear all reset controls. API combined keyword, category, availability, min/max price, location and sort to find only the tagged listing; zero-result, ascending price, radius, and distance-sort checks passed. |
| 4. Resource management | **PASS** | API create/edit/read/availability/mine, ownership denial, image URL, and numeric result types passed. Browser owner form loaded a local image URL preview, created resource 15, edited it, showed it in My Resources, Explore, and its detail page. A second owner listing (16) supported the browser booking flow. All three tagged listings created this run were later removed. |
| 5. Recommendations | **PASS** | Browser displayed ranked listings, per-item scores and explanations, and explicitly labelled the engine as rule-based. API returned `local-scoring` with scores in descending order. No external AI provider was configured; external-model behavior and provider-outage fallback were therefore **not verified**. The system was not mislabelled as external AI. |
| 6. Map | **PASS** | Browser rendered 11 resource markers, a marker popup with category, price and availability, a detail link, and a selected resource card. Map had no horizontal overflow at 375, 768, or 1440 px. A geolocation request was initiated but did not resolve in the automation browser; permission grant/denial behavior remains **unverified**. The optional-location explanation and address-search control remained visible. |
| 7. Booking | **PASS** | Browser borrower submitted booking 46 for a two-hour window and saw an ₹80 estimate and Pending checkout state. API rejected invalid dates and owner self-booking. Two concurrent overlapping requests against a tagged resource produced one HTTP 201 and one HTTP 409; the database contained one pending row. |
| 8. Approval | **PASS** | Browser owner saw one pending request and one unread notification, approved it, and saw Approved in Upcoming with ₹80 estimated. Borrower saw Approved in My bookings. API denied borrower approval and premature completion, and verified rejection and borrower cancellation on separate tagged bookings. After moving only tagged booking 46 into the past, the browser owner completed it and saw ₹80 earned in History. |
| 9. Payments and reviews | **PASS** | Browser checkout stated payment was simulated, recorded ₹80 via simulated UPI, showed a `SIM-` reference, payment-history row, and receipt control. Browser borrower submitted a 5/5 review after completion; the detail page showed one 5/5 review and the review action disappeared from My bookings. API verified server-calculated amount, duplicate payment/review HTTP 409, and pre-completion review restriction. No real financial transaction occurred. |
| 10. Analytics and notifications | **PASS** | Browser owner dashboard showed real zero-state metrics before listing; Demand analytics rendered category/month/weekday/hour charts, statistical baseline disclaimer, and the tagged resource row. Owner request totals changed from Pending 1 to Upcoming ₹80 to Earned ₹80. Borrower notification page showed approval/payment events; individual read and read-all controls reduced unread count to zero. API dashboard listed count matched a database `COUNT(*)`, and demand, payment histories, recommendations, and notification endpoints returned expected structures. |

## Security, compatibility, and integrity

- The restricted runtime role could not update `acrep.users.role` or delete users. API role checks and JWT failures behaved as expected. A temporary API process on port 5017 received 22 invalid login requests: initial responses were 401 and the last two were 429. The temporary process was stopped, so its in-memory limiter did not affect the existing server.
- Security headers included `X-Content-Type-Options: nosniff`; `X-Powered-By` was absent. The configured localhost origin received CORS permission and an untrusted origin did not.
- Browser pages checked during this run had no captured console **errors**. React Router future-flag **warnings** appeared on the landing page. Network failures were not independently instrumented, so this is not a claim that every request succeeded.
- PostgreSQL results used by the UI remained compatible with the tested TypeScript pages: numeric prices, IDs, counts, ratings, durations, and payment amounts rendered. The frontend typecheck and production build passed.
- Final read-only audit: 13 users, 11 resources, 42 bookings, 37 payments, 13 reviews. Zero active overlapping booking pairs, self-bookings, invalid payment amounts/payers, invalid review relationships, duplicate payment groups, or duplicate review groups. These checks cover the queried invariants, not every possible data rule.

## Test records and cleanup

| Origin | Created | Final state |
|---|---|---|
| API harness, tag `phase5e2e_1797945908185_b45e72` | Users 14 and 15; resource 14; bookings 43, 44, 45; payment 38; review 15 | Resource 14 and its three bookings, payment, and review were removed by the guarded API cleanup. Users 14 and 15 remain. |
| Browser, tag `phase5browser_1797945968474` | Owner 16, Borrower 17; resources 15 and 16; booking 46; one simulated payment and one review | Resources 15 and 16, booking 46, the associated payment and review were removed after exact owner, borrower, name, and active-booking checks. Users 16 and 17 remain. |

Final verification found **zero** of the run's tagged resources or bookings and the marketplace returned to 11 listings. Sixteen private notifications linked to the four tagged users remain. The restricted runtime role has no user-delete privilege; no privileged cleanup was attempted. The retained users and notifications are not shown as marketplace listings. Any future removal of those exact accounts requires separately reviewed owner-level cleanup and was outside this run.

## Bugs, fixes, and remaining limitations

No application bug was confirmed in the tested paths, so no application source or business rule was changed. The only test-harness/environment issue was the misleading initial non-elevated port observation, which caused duplicate startup attempts. The duplicates were stopped and the original servers were used. A syntax check of the new test script, `git diff --check`, all automated checks, and the final endpoint checks passed.

Unverified: actual browser permission denial/grant, live external-AI provider and forced outage fallback, cross-browser behavior, screen-reader accessibility, sustained load, production deployment, and a fully isolated test database. The rate limiter uses process memory and would need a shared store or edge enforcement for multiple production instances. The development database retains four tagged test users and their private notifications from this run.

Production readiness: the verified local workflows function with TLS and restricted privileges, and simulated payments are clearly labelled. Public production readiness still requires an isolated repeatable test environment and the unverified accessibility, location, load, external-provider, and deployment checks.

Files added this run: `backend/tests/phase5.e2e.mjs` and this report. No existing application code was modified, and no commit or push was made.
