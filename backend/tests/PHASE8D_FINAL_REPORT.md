# Phase 8D — final bug fixing and live verification

## Deployment state

- Frontend: https://acrep-fullstack.vercel.app
- Backend: https://acrep-api-ayushpanaskar1234.onrender.com
- GitHub `main` and the currently deployed baseline: `fcc290081a597de6125802b575175c84a7aa9865` (remote checked during this phase).
- The fixes below are **local only**. No commit, push, Vercel redeploy, or Render redeploy occurred in Phase 8D. Verify the new Vercel commit after publication; Render code did not change.

## Confirmed bugs and fixes

| Severity | Finding and root cause | Local fix and evidence |
| --- | --- | --- |
| Medium | AI search in `frontend/src/pages/Explore.tsx` resolved Gemini's category name against `cats.data` only when interpretation returned. A faster AI response left `category_id` blank permanently, broadening the search. | Retain the pending category name, resolve it when the category request completes, and apply the corresponding ID. A failed category request has a Retry control; an unknown name produces a warning while other filters remain. Four mocked browser regressions pass, including a deliberately delayed category response and conventional search/sort. |
| Medium | Secondary sidebar, resource-card and recommendation-score text had insufficient contrast on light backgrounds; an overriding notification navigation label did not match its visible text. Leaflet attribution links relied on color alone. | Darkened the secondary text in `Layout.tsx`, `ResourceCard.tsx` and `Recommendations.tsx`, used the navigation link's visible text as its accessible name, and underlined map attribution links in `index.css`. The final expanded local Chrome axe audit found zero WCAG A/AA violations across 13 tested pages. Initial local Firefox and WebKit audits also found zero on Landing, Explore, owner Dashboard, and Add Resource. These fixes are not live yet. |
| Low (test harness) | The old Phase 8B regression expected Render to allow its own origin, reflecting the backend-only deployment stage. Production now allows the stable Vercel origin. | Updated `phase8b.live.mjs` to check the actual Vercel origin. Re-run passed. No production CORS setting was changed. |

## Actual test execution

| Check | Result |
| --- | --- |
| Backend unit tests, `npm test` | **19/19 pass** |
| Frontend `npm run typecheck` | **Pass** |
| Frontend `npm run build` | **Pass** |
| Frontend `npm run test:browser` | **4/4 pass**: slow categories, failed categories and retry, unknown category, conventional search/sort |
| Phase 5/6/7 local read-only regression, `node tests/phase7.regression.mjs` | **Pass**: health, readiness, seven categories, resource search, demo login, dashboard, bookings, payments, notifications, recommendation and demand APIs, secure headers/CORS, invalid AI input, pricing, description, local security smoke |
| Phase 8B live read-only regression | **Pass** after CORS test-harness correction: 7 categories, 11 resources, authentication/JWT, search, pricing, demand, 6 recommendations. Gemini returned `external-ai` for search, description, and recommendation query interpretation; resource ranking remained local. |
| Chrome, Firefox, WebKit live read-only browser journeys | **Pass** for anonymous protected redirect; borrower and owner login/logout, dashboards, booking/payment history, recommendations, notifications, profile, favourites, owner bookings/resources, role denial, Add/Edit Resource smart pricing, and an external-AI description draft. The final Chrome run also opened an actual past booking, simulated receipt, existing resource review, and owner received-payment list. No save or other mutating browser action was allowed. |
| Live Chrome accessibility audit | The expanded audit found contrast failures on Explore and most signed-in pages, including 17 elements on Recommendations; a notification label mismatch also occurred on several owner pages. Landing had none. These reflect the old deployed commit and were absent in the final local 13-page Chrome audit after fixes. |
| Local Chrome, Firefox and WebKit accessibility and read-only browser recheck | **Pass** on Landing, Explore, owner Dashboard and Add Resource with zero axe WCAG A/AA violations. The final expanded Chrome audit covered 13 pages, including bookings, payments, recommendations, notifications, profile, favourites, owner bookings/resources and analytics, with zero violations after the score-contrast fix. WebKit recorded three requests cancelled by page navigation; no HTTP error, console exception or genuine network failure was captured. |
| Backend and frontend `npm audit --audit-level=low` | **0 reported vulnerabilities** in each audit. |
| Live HTTPS/CORS/readiness probe | **Pass**: TLS certificate authorized, `/api/health` and `/api/ready` OK, 7 categories, exact Vercel origin allowed, hostile origin not allowed, OPTIONS preflight 204, HSTS and `nosniff` present, rate-limit policy header present. Total probe time 984 ms; this was a warm response, not a cold-start measurement. |

Browser checks allowed only GET/HEAD/OPTIONS plus login, pricing, and description POST calls. They blocked all other browser write requests. The expanded live Chrome run captured zero browser exceptions, console errors, HTTP errors or genuine failed network requests; 18 in-flight requests were cancelled as pages navigated. The demo-account database counts and foreign-key checks after browser testing matched the pre-test baseline.

## Approved tagged live transaction and cleanup

The user explicitly approved one tagged transaction on the deployed database because no isolated staging database is configured. Tag: `phase8d_1798138759312_1a64df`. Generated credentials stayed in memory and were never printed. Only newly created records were modified.

| Step | Actual result |
| --- | --- |
| Register and log in one Owner and one Borrower | Pass; user IDs 19 and 20; assigned ordinary `user` role |
| Create and edit tagged resource | Pass; resource ID 18; owner ID verified |
| Book and approve | Pass; booking ID 48; server-computed amount ₹40; owner approval |
| Pay | Pass; simulated UPI payment ID 40, ₹40, `Paid`; duplicate attempt HTTP 409 |
| Complete and review | Pass after the requested future start time elapsed; 5-star review ID 18; duplicate attempt HTTP 409 |
| Database relationship check | Pass: exact resource owner, borrower, payer, reviewer, `Completed` status, amount and simulated flag |
| Guarded listing cleanup | Pass: after matching resource ID, owner ID and tag, the owner API deleted resource 18. Cascading deletion removed booking 48, payment 40 and review 18. Exact-ID queries confirmed zero remain. |

**Remaining tagged private data:** users 19 and 20, and notifications `(33,19), (34,20), (35,19), (36,20), (37,20), (38,19)`. The runtime role lacks permission to delete users. The exact-ID, transactional, guarded manual cleanup is in `backend/sql/postgres/manual/phase8d_tagged_account_cleanup.sql`; it has **not** been executed. Review it and run it in Supabase SQL Editor with an authorized role. It refuses to proceed if identities, notification counts or other linked records differ. No existing demo account or resource is targeted.

After tagged listing cleanup, the read-only database audit found 4 demo users, 11 demo resources, 43 bookings, 37 payments, 13 reviews and 22 notifications (the earlier notification baseline was 16; the six extra notifications belong only to the tagged accounts). It found zero orphan resources, bookings, payments or reviews, invalid payment or review relationships, or active booking overlaps. Exact tagged resource, booking, payment and review IDs are absent. The two remaining tagged users have zero resources, bookings, payments, reviews, favourites and reports. These checks cover the stated invariants, not every possible database rule.

## Security, reliability and compatibility

- No `.env` file, private CA file, local dependency directory, build output or browser artifact is tracked. A high-confidence credential-pattern scan found zero hits in candidate publication files, existing Git history and the frontend production output. The `.env.example` and one existing test use placeholders/environment references; no value was printed.
- HTTPS certificate verification remained enabled. No Supabase privileges or `TRUST_PROXY_HOPS` setting was changed. Render exposed rate-limit policy headers, and the local Phase 7 security smoke passed its auth rate-limit check. Proxy client-IP attribution and distributed rate limiting remain unverified with `TRUST_PROXY_HOPS=0`.
- The existing frontend showed loading skeletons and retry recovery under a simulated 3.5-second delay in Phase 8C. A genuine idle Render Free cold start did not occur during this phase; the observed live probe was warm.
- The current browser checks covered Chrome, Playwright Firefox and Playwright WebKit. They are automated checks, not a complete manual assistive-technology audit. Browser console and failed-request checks were limited to the captured journeys.
- Payments are simulated; no real payment processor was used. Forecasts and pricing draw on limited seeded data and retain demo/estimate labels.

## Publication checkpoint and readiness

Proposed commit: `fix: resolve AI search category race condition and finalize deployment verification`.

Include the Explore fix, accessibility changes, browser test and dependency lockfile, guarded cleanup SQL, Phase 8B/C and 8D reports, and read-only/test harnesses after staging review. The currently deployed frontend still has the AI-category race and old accessibility findings. **Do not claim the fix is live until a new commit is approved, pushed, Vercel deploys that exact commit, and the production browser regression is repeated.** Render backend code does not require redeployment for these frontend changes.

Before broader production use, run the guarded tagged-account cleanup, provide an isolated staging database for repeatable transaction tests, verify Render cold-start experience and proxy client-IP handling, add operational monitoring and backup recovery rehearsal, and treat simulated payments and demo-based forecasts as demonstrations.
