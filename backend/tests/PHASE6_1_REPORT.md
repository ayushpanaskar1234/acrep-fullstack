# ACREP Phase 6.1: external AI integration and verification

Run date: 2026-12-23. Workspace: local ACREP full-stack project. This report distinguishes observed results from pending browser checks. No credentials or connection strings are included. No database write, schema change, privilege change, commit, push, or deployment was performed during the checks recorded below.

## Existing architecture and provider selection

The Phase 6 implementation already sends OpenAI-compatible `POST /chat/completions` requests from `backend/src/services/ai.js` using `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL`. It uses an eight-second timeout, backend-only bearer authorization, validated JSON filters for natural-language search, a constrained description draft, and deterministic local fallback. Recommendations, pricing guidance, and demand forecasts are local algorithms; external AI does not generate recommendation explanations, prices, or predictions. The frontend shows local/external source labels where applicable.

Google's [OpenAI compatibility documentation](https://aistudio.google.com/docs/openai) confirms the compatible base `https://generativelanguage.googleapis.com/v1beta/openai` and bearer-key chat-completions format. Google's [model documentation](https://aistudio.google.com/docs/models) lists `gemini-3.5-flash-lite`; its [pricing page](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) lists free input and output tokens for that model, subject to project eligibility and rate limits. Google recommends newer models for new projects rather than 2.5 Flash-Lite. The user chose Gemini. Groq's [OpenAI compatibility documentation](https://console.groq.com/docs/openai) also matches the current adapter, but it was not configured.

The user obtains a key from [Google AI Studio](https://aistudio.google.com/apikey) and saves it only in ignored `backend/.env`:

```dotenv
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_API_KEY=<paste your private key locally>
AI_MODEL=gemini-3.5-flash-lite
```

Do not paste the key into chat, put it in a frontend `VITE_` variable, or enable paid billing for this test. `backend/.env` is ignored by Git; `git check-ignore -v backend/.env` confirmed that rule. Google states that free-tier submitted content may be used to improve its products, so avoid private owner content in provider tests.

## Changes made

- Added a backend unit test for HTTP 401 invalid-provider credentials and HTTP 429 provider rate limits, checking both search and description fallback.
- Tightened the description prompt after a real Gemini draft claimed a resource was “available” without availability input. That response was correctly rejected. The validator now rejects any “available” claim while accepting harmless, grounded phrasing such as “listed under Power Tools in Baner, Pune.” The corresponding unit test covers both cases.
- Updated the Phase 6 read-only smoke script to accept correctly labeled external or local results. Added opt-in, read-only live provider, diagnostic, invalid-key, and calculation audit scripts under `backend/tests/`.
- Clarified Gemini configuration in `backend/.env.example` and `README.md`. No provider SDK or architecture rewrite was needed.
- Fixed a confirmed tablet-width overflow in the Recommendations filter form by giving the controls two columns until there is enough room for four; the action buttons can wrap.
- Files changed for Phase 6.1: `README.md`, `backend/.env.example`, `backend/src/services/ai.js`, `backend/tests/phase6.test.js`, `backend/tests/phase6.readonly.mjs`, `backend/tests/phase6_1.live.mjs`, `backend/tests/phase6_1.provider_diag.mjs`, `backend/tests/phase6_1.invalid_key.mjs`, `backend/tests/phase6_1.calculations.mjs`, `frontend/src/pages/Recommendations.tsx`, and this report. The user's ignored `backend/.env` was populated locally by the user. Earlier uncommitted Phase 5 and Phase 6 work remains untouched.
- This report records checks and limits. The API key is never printed, logged, or written into tracked files.

## Actual checks so far

| Check | Result |
| --- | --- |
| Backend unit suite | Passed: 19/19, including missing settings, malformed model output, timeouts, 401/429 responses, search validation, recommendation scoring, pricing, and forecast thresholds. Provider failures in these tests are mocked, not live calls. |
| Frontend TypeScript | Passed: `npm run typecheck`. |
| Frontend production build | Passed: `npm run build`. |
| Existing Phase 5 read-only API regression | Passed: health, readiness, resources, profile, dashboard, bookings, payments, notifications, recommendations, demand, login, security headers, and CORS. |
| Phase 6 read-only API regression | Passed against the Gemini-enabled backend: seven categories; three search examples; pricing, description, recommendation, and demand endpoints; role checks and validation. It returned `external-ai` for description and `local-scoring + LLM query parsing` for recommendations. |
| Existing server's assistant rate limit | Observed HTTP 429 after repeated checks. The first attempt at the Phase 6 smoke suite therefore failed at its first intelligent request; the fresh temporary process passed. This is the configured 30 requests/IP/15-minute limiter, not a provider response. |
| Whitespace and secret tracking | `git diff --check` found no whitespace errors. `backend/.env` is ignored. |
| Live Gemini requests | Passed: synthetic EV charger query returned validated structured filters with `source: external-ai`; synthetic drill description returned `source: external-ai` after the grounded-prompt adjustment. Recommendation query returned six locally scored items with `interpretation_source: external-ai`. |
| Live invalid key | Gemini rejected a deliberately fake key with HTTP 400; ACREP returned `local-rules`. The actual key was not sent in this check. |
| Calculation audit | Passed: category totals matched 40 historical bookings. Four-week moving-average forecast returned `[3,3,3,3]`, with demo-data label. Power Tools price range for Baner was ₹31.50–₹47.26/hr, midpoint ₹39.38, from three same-category comparables; demo data was flagged. |
| Database counts | Read-only count after tests: 13 users, 11 resources, 42 bookings, 37 payments, 13 reviews, unchanged from the Phase 6 baseline. |
| Authenticated browser, Add Resource | Passed without saving: selected the demo Owner account, entered synthetic drill details, requested a ₹31.50–₹47.26/hr price range with a demo-data warning, explicitly applied the ₹39.38 midpoint, then edited the price to ₹42. Gemini placed an `External AI draft` in the editable description field, which was edited successfully. The unsaved form was discarded. |
| Authenticated browser, Edit Resource | Passed without saving: existing demo listing 3 opened at ₹30/hr. The suggestion showed ₹38.85–₹58.27/hr from two comparables and did not change the ₹30 field. Clicking `Use ₹48.56` changed the form field only. `Cancel` returned to My Resources, which still displayed ₹30/hr. A final read-only SQL check confirmed resource 3 remained at ₹30/hr. |
| Authenticated browser, analytics and recommendations | Passed: demand page showed 40 observed bookings, Power Tools as top category, 04:00 UTC peak hour, −14% recorded-month change, a separate baseline chart, backtest error, and demo-data disclaimer. Recommendations showed local reasons and an explicit label that Gemini interpreted the query while ranking stayed local. |
| Responsive regression | A 774 px viewport exposed the recommendation action button beyond the right edge (document width 846 px). After the grid fix, document width was 759 px at 774, 360 px at 375, and 1425 px at 1440; no horizontal overflow at the tested sizes. |

## Live AI and browser verification

Actual validated search response for “Find an EV charger under ₹100 per hour in Pune”: category `EV Chargers`, maximum hourly price `100`, location `Pune`, and `source: external-ai`. Gemini's accepted synthetic description was: “Cordless drill is listed under Power Tools in Baner, Pune. Please contact the owner to confirm details.” The generated text was returned as editable, and no listing was saved.

For a recommendation query about parking in Pune, the response reported `engine: local-scoring + LLM query parsing`, `interpretation_source: external-ai`, six results, and first-item reasons “Listed in Pune” and “Matches your keywords.” Those reasons came from ACREP's local scorer; no external explanation endpoint exists.

An earlier Gemini response said “Cordless drill available in the Power Tools category located in Baner, Pune.” The checker rejected the unsupported availability claim and returned the local template. This observed behavior led to the prompt and validator change above. A subsequent real response passed validation. The provider sometimes returns JSON inside Markdown fences for search; the existing parser handled that format.

The user entered the existing demo Owner password in the local ACREP browser. Add and Edit Resource were tested through the signed-in UI without saving. No test listing has been created.

## Known limitations and production blockers

- The user's project accepted actual requests to `gemini-3.5-flash-lite` during this run. Future free-tier quota and availability can change; the app retains local fallbacks.
- The external draft guard may reject useful model wording and use the local template. That fallback is intentional but should be judged using real responses.
- Gemini's free-tier data terms must be reviewed before sending real user-provided listing text. The development tests use synthetic text.
- Pricing and forecasting are estimates based on limited data that includes demonstration records. They are not trained models or guaranteed market prices.
- Form submissions and persistence of a newly created listing were not exercised because no isolated test database was available for this Phase 6.1 run. The authenticated browser checks tested the price, draft, edit, and discard interactions without database writes. Future write-path tests should use isolated records and preserve existing demo data.
