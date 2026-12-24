# ACREP Phase 6: AI integration and intelligent marketplace report

Run date: 2026-12-23. Target: the existing local ACREP workspace, Express API on `localhost:5000`, Vite frontend on `localhost:5173`, and the configured Supabase development database. Phase 6 checks were read-only. No data was inserted, updated, or deleted; no schema, privilege, TLS, or authentication setting was changed. No commit, push, or deployment was performed.

## Features implemented

| Feature | Implementation and user experience |
| --- | --- |
| Personalized recommendations | Existing local scoring now incorporates saved listings and categories, previous booking categories, a budget inferred from past bookings when no explicit budget is supplied, city, distance, review quality, resource availability, and selected booking time. Each ranked item includes reasons tied to factors that actually contributed. A new user receives useful results using current filters, location, price, and quality signals without requiring booking history. The page identifies local scoring and separately indicates when an external model interpreted search text. |
| Natural language search | Explore accepts everyday search text and maps it to validated category, maximum price, minimum rating, location, near-me, sort, and keyword filters. Conventional search and filters remain available. Supported local examples include EV charging below ₹100 in Pune, affordable parking in Baner, and highly rated power tools near me. The UI shows the applied filters and the interpretation source. An optional external model may suggest filter JSON, which is validated against known categories and allowed values. Model text never becomes SQL. |
| Demand insights and forecast | Existing demand charts remain. The demand page now calls out the historical booking total, most booked category, peak booking start hour in UTC, and change between the last two recorded months. Historical values are clearly distinct from the existing four-week moving-average projection. The projection requires at least 20 past bookings spanning 8 weeks, otherwise it explains why a forecast is unavailable. The page labels insights based on demo data. |
| Smart pricing | Add and Edit Resource forms can request an optional, read-only price guide. It uses the median price of up to 100 active listings in the same category, preferring same-area listings when at least two exist; a small bounded adjustment reflects approved/completed bookings in the last 90 days. It presents an 80–120% range, midpoint, sample count, scope, explanation, and demo-data disclosure. The owner must explicitly click to use the midpoint and can edit or ignore it. Existing listing prices are never changed by the suggestion endpoint. |
| Description drafting | Add Resource offers an optional Generate Description action using entered name, category, and address. The local template is grounded in those fields. The optional external response is accepted only when it passes length, number, risky-claim, and vocabulary checks; otherwise the local template is used. The resulting text is shown in the editable description field for owner review before saving. |

## Architecture and safeguards

- `POST /api/intelligence/search/interpret` accepts 3–300 characters and returns structured filters plus `source: local-rules` or `external-ai`. `POST /api/intelligence/pricing` and `/description` require an authenticated Owner or Both account. All three routes share a 30 requests per IP per 15 minutes limit and validate inputs.
- All provider calls remain on the backend. The existing `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` configuration is reused. Calls use the OpenAI-compatible chat-completions format, an 8-second timeout, and an HTTPS endpoint (localhost HTTP is allowed for local development). An absent or failing provider falls back to local rules/templates. The API and UI label the actual source.
- The optional model can only return candidate search filters or description text. Category IDs and resource query values are validated; resource SQL uses server-authored parameterized queries. No generated SQL is executed.
- Recommendation scoring, price advice, and forecast are explainable local algorithms, not claims of generative model inference. The forecast is a flat four-week moving-average baseline with a backtest mean absolute error. Neither forecast nor price advice automatically changes marketplace records.
- Existing JWT, account-type checks, PostgreSQL role, transactions, and certificate validation were retained.

## Files changed for Phase 6

`backend/src/services/ai.js`, `backend/src/services/recommend.js`, `backend/src/services/forecast.js`, `backend/src/services/pricing.js` (new), `backend/src/routes/intelligence.js` (new), `backend/src/routes/analytics.js`, `backend/src/routes/resources.js`, `backend/src/index.js`, `backend/.env.example`, `backend/tests/phase6.test.js` (new), `backend/tests/phase6.readonly.mjs` (new), `frontend/src/pages/Explore.tsx`, `frontend/src/pages/ResourceForm.tsx`, `frontend/src/pages/Recommendations.tsx`, `frontend/src/pages/Analytics.tsx`, `README.md`, and this report. Other pre-existing uncommitted Phase 5 workspace files were left in place.

## Actual verification

| Check | Result |
| --- | --- |
| Backend `npm test` | **Passed:** 18/18 tests, 0 failures. Seven Phase 6 tests cover local language examples; model JSON validation and SQL rejection; missing credentials, invalid responses, and timeouts; grounded description fallback; ranking and cold start; smart pricing; demand insights and insufficient forecast history. Provider failures were simulated with an injected fetch in unit tests. |
| Frontend `npm run typecheck` | **Passed:** TypeScript reported no errors. |
| Frontend `npm run build` | **Passed:** Vite production build completed. |
| `node tests/phase6.readonly.mjs` | **Passed:** live local API health/readiness, seven categories, three natural-language examples, rating filter, input validation, owner/borrower permissions, price suggestion, local description source, recommendation metadata, and demand insights. |
| `node tests/phase5.readonly.mjs` | **Passed:** existing read-only health, categories, resources, detail, search, profile, dashboard, bookings, payments, notifications, recommendations, demand, login, headers, and CORS checks. |
| Browser, Explore | **Passed:** entered the Pune EV charger example in the running UI; the page displayed the category/₹100/location filters and two matching listings. Conventional text search for “drill” still displayed two listings. Checked widths 375, 768, and 1440 px with no horizontal overflow or console errors. |
| Development DB integrity | **Passed for the checked invariant:** final read-only counts were 13 users, 11 resources, 42 bookings, 37 payments, 13 reviews, equal to the prior Phase 5 baseline. The PostgreSQL connection reported `tlsEncrypted: true` and `certificateAuthorized: true`. |
| `git diff --check` | **Passed:** no whitespace errors; Git emitted only line-ending conversion notices. |

An initial smoke attempt ran while the local server was unavailable to that process and failed to connect. After using the stable running backend, both read-only smoke suites passed. No application defect was inferred from the initial connection error.

## External AI integration status

The current development configuration has no complete external AI provider settings. No real model request was made in this run, so external model connectivity and output quality are **unverified**. The application currently provides local interpretation, local recommendation scoring, baseline forecasting, comparable-based pricing, and local description drafting. Unit tests exercised mocked provider success, invalid output, and timeout paths; those tests do not establish that a real provider works.

To configure a compatible provider, place `AI_BASE_URL` (HTTPS API base), `AI_API_KEY`, and `AI_MODEL` in `backend/.env` only, using the provider's documented endpoint and model. Restart the backend, then test the interpretation and description actions and inspect each response's `source` field. Never put the key in a `VITE_` variable, frontend file, or committed `.env.example`. The optional provider may receive the search text or resource name, category, and address; use a provider and data-handling terms appropriate for that content. No paid service was configured by this work.

## Limitations and follow-up

- Local natural language parsing is intentionally narrow and English-oriented. Unrecognized phrasing remains usable through conventional search and filters. “Near me” depends on a user location being available; the parser does not invent one.
- Rating/ranking signals require reviews; new or little-reviewed listings have less evidence. Recommendation weights and pricing bands are heuristics, not trained predictions or guaranteed fair-market prices.
- Pricing may use demo comparables and reports that fact. The 90-day booking adjustment is small and capped; it does not account for resource condition, exact capacity, operating cost, or seasonality.
- A moving average cannot predict events or seasonality. Short history returns an insufficient-data response; existing demo bookings can influence historical charts and any available forecast.
- The defensive external-description checker may reject a useful model draft and choose the local template. Owners can edit the draft. An external model could still produce language that needs human review.
- Authenticated Add/Edit Resource and demand pages were covered by API checks, TypeScript, and build, but their full browser interactions were not executed in this run. The user requested an isolated database or approval before write tests; Phase 6 used read-only verification and created no tagged records. A future isolated environment should exercise end-to-end owner interactions and a real configured provider, if one is selected.

## How to explain ACREP's AI features in a demonstration

“ACREP is an intelligent resource marketplace. It ranks listings from a person's interests, saved resources, booking history, location, budget, ratings, and availability, and shows why each result was recommended. People can describe what they need in everyday language; ACREP turns that request into safe search filters. It summarizes past demand, offers a cautious short-term baseline forecast when enough data exists, suggests prices from comparable listings, and drafts editable resource descriptions. These features work locally without a paid model. An optional external AI model can help interpret language or draft text, but the app validates its output, labels its source, and falls back safely when it is unavailable.”
