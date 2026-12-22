# ACREP PostgreSQL QA report

Run date: 2026-12-21. Target: configured development Supabase project through the verified TLS session pooler, Express on localhost:5000, Vite on localhost:5173. No demo rows were deleted or modified. The live suite created unique `qa_` accounts and a listing; those records remain because the restricted runtime role has no user-delete privilege. Browser QA also created one tagged Both account and logged it out.

## Execution results

| Check | Result | Evidence |
|---|---|---|
| Backend unit tests | Pass | 11/11 passed (`npm test`) |
| Frontend TypeScript | Pass | `npm run typecheck`, exit 0 |
| Frontend production build | Pass with warning | `npm run build`, exit 0; main JS 808.74 kB before gzip |
| Live API integration | Pass | 13/13 groups in `npm run test:integration` |
| Database integrity audit | Pass | No own-resource bookings, invalid payments/reviews, active overlapping pairs, or duplicate active payments |
| TLS | Pass | Client socket reported encrypted and certificate authorized |
| Public browser flows | Pass | Landing, Explore search, map markers, resource detail, login/register forms |
| Authenticated browser pages | Pass for load/API integration | Dashboard, recommendations, favourites, bookings, owner requests, my resources, resource form, analytics, payments, notifications, profile |

The integration run used tag `qa_1797875003969_1e6678` and created QA user IDs 9, 10, and 11. The browser pass created one additional QA Both account. The audit found 4 QA users, 4 demo users, and 10 demo resources. The QA listing makes Explore show 11 resources. No QA account retained the admin role.

### Live API checks executed

Registration and role spoofing rejection; duplicate email; login and invalid credentials; missing/invalid JWT; profile read/update; owner/borrower/Both permissions; resource create/read/update/delete, ownership, mine/similar/availability; text/category/price/status/location filters, sort, pagination, and radius; invalid and own-resource bookings; concurrent overlapping bookings (one 201, one 409, one stored); approval and premature-completion gate; simulated UPI payment and duplicate rejection; review gate, completion, and duplicate rejection; rejection and cancellation; favourites, reports, notifications, reminder idempotence; dashboard, demand, and recommendations; admin summary, report resolution, suspension, inactive-account enforcement, and demotion; restricted database grants.

The completion check moved only a QA booking into the past. This permitted exercising the public completion and review endpoints without changing seeded demo bookings. The admin check temporarily promoted a QA user and restored its ordinary role afterward.

### Frontend and API compatibility

The API suite checked number types for resource IDs, price, latitude, demo flag, rating, and dashboard metrics. The browser rendered the numeric prices, ratings, counts, category options, map markers, recommendations, and analytics headings. `frontend/src/lib/types.ts` expects numeric flags; the PostgreSQL parser still provides these values. The frontend production build and TypeScript check passed.

The browser was first opened at `127.0.0.1:5173`, where API calls failed because CORS allows `localhost:5173`. At the documented `localhost:5173` origin, Explore loaded and search narrowed to one result. This is a local-origin configuration difference, not a database failure.

## Issues and risks

| Severity | Finding and root cause | Affected files | Recommended fix |
|---|---|---|---|
| High | The runtime `acrep_app` role can update `users.role`. The setup grants table-wide `UPDATE` on users; this exceeds the columns used by the API. The test role was able to promote a QA user directly. No API privilege bypass was found. | `README.md` role grants; `backend/src/routes/auth.js`, `admin.js` | As database owner, revoke table-wide `UPDATE` on `acrep.users` and grant update only on `full_name`, `phone`, `address`, `city`, `pincode`, `account_type`, and `is_active`. Verify profile and admin status endpoints afterward. |
| Medium | Live integration tests leave tagged QA users/listings because the runtime role cannot delete users. Repeated runs add visible Explore records; there is no separate test database configured. | `backend/tests/live.integration.mjs`, environment setup | Use a dedicated test Supabase project or test role/schema. Remove the tagged records with owner credentials after review, using exact QA IDs only. |
| Medium | Rate limiting and security header middleware are absent. This predates the PostgreSQL migration and increases public-deployment risk. | `backend/src/index.js` | Add bounded request controls and security headers in a separate production-hardening phase. |
| Low | `127.0.0.1:5173` cannot call the API with the current CORS origin, while `localhost:5173` works. | `backend/.env` configuration; `backend/src/index.js` | Document the canonical localhost URL or include both loopback origins in local `CORS_ORIGIN`. |
| Low | The browser registration form requires phone, city, and pincode even though the backend profile validator treats them as optional. | `frontend/src/pages/Auth.tsx`, `backend/src/routes/auth.js` | Align form and API requirements when product requirements are settled. |
| Low | Vite warns that the main JS bundle is 808.74 kB. Routes are statically imported. | `frontend/src/App.tsx` | Consider route-level code splitting after functional work is stable. |

## Not verified in this run

- A configured external AI provider; local scoring and the no-query recommendation path passed.
- Browser checkout, edit-resource, and admin pages as an authorized user. Their underlying API flows were exercised, but those exact UI screens were not walked through.
- Cash payment creation, simultaneous duplicate payment requests, simultaneous approvals, and Approved-booking cancellation inside the two-hour cutoff.
- Load, accessibility, cross-browser, mobile viewport, and production deployment behavior.
- Exhaustive runtime type checks for every nested analytics/chart field. Relevant endpoints returned 200 and rendered in the browser.

## Production readiness and Phase 4

The migrated development application is functional on the tested flows. It is not yet ready for public production deployment. First narrow database role grants and verify the affected endpoints. Next establish an isolated test project so API tests can run without accumulating QA rows. Then extend automated checks for the unverified concurrency and UI paths, add rate limiting/security headers, and run accessibility and load tests. Keep simulated payments clearly labelled until a real payment design and security review are complete.
