# ACREP — Community Resource Exchange

ACREP lets neighbours and small organisations list, discover, book, and review shared resources such as tools, parking, chargers, and equipment. It addresses the difficulty of finding nearby resources and coordinating access. `backend/` is an Express API backed by Supabase PostgreSQL; `frontend/` is React + TypeScript + Vite + Tailwind. The browser only calls Express. Authentication uses bcrypt and Express JWTs.

## Features and architecture

- Owners manage listings and approve booking requests; borrowers search, save favourites, book, make simulated payments, and review completed bookings. Administrators moderate users, listings, and reports.
- Search supports ordinary filters and optional natural language interpretation. Recommendations, demand analysis, and price guidance operate on marketplace data. Listing description drafting can use Gemini when configured.
- The map displays listings and approximate location. Availability refreshes by polling, and the analytics page separates observed data from forecasts.

```mermaid
flowchart LR
  U[Browser] --> F[React on Vercel]
  F -->|HTTPS REST and JWT| B[Express on Render]
  B -->|verified TLS, acrep_app| P[(Supabase PostgreSQL: acrep schema)]
  B -->|optional HTTPS model calls| G[Gemini]
```

The private `acrep` schema has nine tables: users, categories, resources, bookings, payments, reviews, favourites, notifications, and reports. Integer IDs and foreign keys link records. Migrations live in `backend/sql/postgres/migrations/`; the original MySQL schema is reference material only. Runtime `acrep_app` has limited table and column privileges; it cannot assign administrator roles. The backend applies ownership, booking, and moderation rules before database writes.

## Setup on Windows 11

Requirements: Node 20+, npm, and a Supabase PostgreSQL project. The current React Router dependency requires Node 20 or later. The original `backend/sql/schema.sql` is retained as a MySQL reference; do not run it against Supabase. If this is the existing ACREP Supabase project, do not rerun initial migrations or seed data; use the existing schema and credentials.

1. In the Supabase SQL Editor, run these files **in order**: `backend/sql/postgres/migrations/001_initial_schema.sql`, `002_indexes.sql`, then `003_categories.sql`. These create the private `acrep` schema and its nine tables. Do not add `acrep` to Supabase's exposed API schemas.
2. Create a dedicated login role for Express in the SQL Editor, substituting a private generated password. Run the following grants. Keep the owner credential for migrations; use `acrep_app` for the running backend. Do not grant access to `anon` or `authenticated`. Express JWTs are not Supabase Auth JWTs, so RLS does not provide the application's per-user authorization; Express enforces that authorization. The private schema and grants prevent Data API access.

   ```sql
   CREATE ROLE acrep_app LOGIN PASSWORD '<private password>';
   GRANT USAGE ON SCHEMA acrep TO acrep_app;
   GRANT SELECT ON ALL TABLES IN SCHEMA acrep TO acrep_app;
   GRANT INSERT (full_name, email, phone, password_hash, address, city, pincode, account_type, is_demo) ON acrep.users TO acrep_app;
   GRANT UPDATE (full_name, phone, address, city, pincode, account_type, is_active) ON acrep.users TO acrep_app;
   GRANT INSERT, UPDATE ON acrep.bookings, acrep.notifications, acrep.reports TO acrep_app;
   GRANT INSERT, UPDATE, DELETE ON acrep.resources TO acrep_app;
   GRANT INSERT ON acrep.payments, acrep.reviews TO acrep_app;
   GRANT INSERT, DELETE ON acrep.favourites TO acrep_app;
   GRANT USAGE ON ALL SEQUENCES IN SCHEMA acrep TO acrep_app;
   ```
3. Get a PostgreSQL connection string from Supabase **Connect**. Use direct connection if your network supports IPv6; otherwise use the **session pooler** (IPv4). Set its database user to the dedicated `acrep_app` role; session pooler usernames use `acrep_app.<project-ref>`. In the Supabase Dashboard, open **Database settings → SSL Configuration → Download Certificate** ([Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres)). Save the downloaded public server root certificate locally as `backend/supabase-ca.crt`; it is deliberately ignored by Git. The backend's `pg` pool uses that CA and verifies the server certificate, including when the copied URL contains `sslmode=require`. Never put this URL in a `VITE_` variable or the frontend.
4. In `backend`, copy `.env.example` to `.env` if no `.env` exists. Edit it locally: set `DATABASE_URL` to the runtime role's connection string and set a random `JWT_SECRET` of at least 32 characters. `CORS_ORIGIN` is an explicit comma-separated list, such as `http://localhost:5173,http://127.0.0.1:5173` for local development; production requires HTTPS origins. An existing `.env` may still have old `DB_*` values; remove those locally. `DB_POOL_SIZE` defaults to 5. The `AI_*` settings remain optional.
5. In `frontend`, copy `.env.example` to `.env` if absent. Set `VITE_API_URL=http://localhost:5000`. Do not put demo passwords or privileged values in any `VITE_` variable. If an older `.env` has `VITE_DEMO_PASSWORD`, remove it locally.

PowerShell terminal 1, starting at `acrep-fs`:

```powershell
cd backend
npm ci
npm run dev
```

PowerShell terminal 2, starting at `acrep-fs`:

```powershell
cd frontend
npm ci
npm run dev
```

`http://localhost:5000/api/health` checks Express. `http://localhost:5000/api/ready` checks PostgreSQL with `SELECT 1` and returns HTTP 503 when unavailable. Verify readiness before using the app. A DNS or IPv6 connection failure usually means the direct endpoint is unreachable: switch to the session pooler. A TLS error means the server certificate could not be validated; check the connection host and `backend/supabase-ca.crt`, and do not disable verification. A permission error means the runtime role needs the grants above. On Windows PowerShell, use `Copy-Item .env.example .env` rather than Unix `cp` if necessary.

To add optional development data, set a private `DEMO_PASSWORD` of at least 12 characters in `backend/.env`, then run `npm run seed` from `backend`. Seeding is opt-in, transactional, skipped when demo users exist, and refused under `NODE_ENV=production`. There is no reset mode and no public demo administrator. Demo accounts: `owner1@acrep.demo`, `owner2@acrep.demo`, `borrower1@acrep.demo`, and `borrower2@acrep.demo`. Locations are approximate Pune coordinates.

To test admin features, register a separate private account and have the database owner set its role to `admin` in the SQL Editor for that exact email. The registration API cannot assign admin roles.

Run backend checks with `npm test`; run frontend checks with `npm run typecheck` and `npm run build`. Database integration requires a configured isolated PostgreSQL database. Do not run destructive tests against a shared project.

## Phase 4 security and test setup

Existing Supabase projects with the earlier table-wide user grants should have the database owner review and manually execute `backend/sql/postgres/migrations/004_runtime_user_privileges.sql`. It revokes table-wide INSERT/UPDATE on `acrep.users` and grants only the columns used by registration, profile updates, admin account status, and the opt-in demo seed. The Express runtime role cannot set `users.role` after this migration. **The migration has not been executed automatically.** Keep the migration credential separate from the runtime `DATABASE_URL`.

Helmet adds response security headers. The API allows 300 requests per IP per 15 minutes, while login and registration share a 20-request limit; limit responses are HTTP 429. JSON requests remain limited to 100 kB. The in-memory limiter is suitable for one Express process; production with multiple instances needs a shared store or edge limiter. `TRUST_PROXY_HOPS` defaults to 0; set it only to the verified number of trusted reverse proxies and ensure the proxy overwrites forwarded headers. The backend rejects weak JWT secrets and invalid production CORS origins. Never place database, JWT, AI, or demo credentials in `VITE_` variables.

Live integration tests require a **separate Supabase test project** with migrations 001–004 and the same TLS CA. Set `ACREP_LIVE_INTEGRATION=1`, `ACREP_TEST_DATABASE_URL` to that project's restricted runtime connection URL, and `ACREP_TEST_OWNER_DATABASE_URL` to that project's owner connection URL before `npm run test:integration`. The owner connection only promotes and restores a tagged test user for admin API checks; the suite confirms the runtime role cannot update `users.role`. Both URLs must identify the same test project, distinct from development. The suite starts an API process on a temporary local port and stops it afterward. QA rows remain tagged for owner-controlled review. The existing development QA rows can be previewed with `SELECT id, email FROM acrep.users WHERE email LIKE 'qa\_%@acrep.test' ESCAPE '\' ORDER BY id;`. Delete only reviewed QA IDs using owner credentials if you decide to clean them up; the application does not do so automatically.

## What is real vs simulated
- **Real:** auth (bcryptjs + JWT), roles, resource CRUD, search/filter/sort, haversine distance, bookings with row-locked overlap checks, server-side pricing, notifications, reviews, favourites, reports/moderation, analytics from stored data, Leaflet/OSM map.
- **Simulated:** payments (`services/payment.js`, labelled everywhere; no card data). Cash stays `Pending`.
- **Optional AI:** set `AI_BASE_URL/AI_API_KEY/AI_MODEL` (OpenAI-compatible) to parse natural-language queries and draft listing descriptions. Without them, validated local language rules and a grounded description template run instead. Ranking, pricing suggestions, and forecasting always use local algorithms; the UI identifies the source.
- **Not live tracking:** the map polls availability every 30 s. Nothing tracks anyone's device.
- **Time zones:** browser local time in the UI → UTC ISO strings → PostgreSQL `TIMESTAMPTZ`. Weekday/hour analytics are UTC.

## Business rules (enforced in backend)
Cannot book own resource · end > start, start in future, 30 min–24 h · resource must be `Available` · overlap with Pending/Approved rejected (transaction + row lock) · approval re-checks conflicts · cancel: Pending anytime, Approved ≥2 h before start · complete only after start · review only by borrower of a Completed booking, one per booking · payment only after approval, one per booking · admin role only via DB (`users.role`).

## API (base `/api`, JWT `Authorization: Bearer …`)
| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET/PUT /auth/me` |
| Categories | `GET /categories` |
| Resources | `GET /resources` (q, category_id, min_price, max_price, min_rating, availability, location, lat, lng, radius_km, sort, page), `GET /resources/mine`, `GET /resources/:id`, `GET /resources/:id/similar`, `GET /resources/:id/availability`, `POST /resources`, `PUT /resources/:id`, `PUT /resources/:id/availability`, `DELETE /resources/:id` |
| Bookings | `POST /bookings`, `GET /bookings/my`, `GET /bookings/owner`, `GET /bookings/:id`, `PUT /bookings/:id/status` {Approved\|Rejected}, `PUT /bookings/:id/complete`, `PUT /bookings/:id/cancel` |
| Payments | `POST /payments` (simulated), `GET /payments/my`, `GET /payments/received` |
| Reviews | `POST /reviews`, `GET /reviews/resource/:id` |
| Notifications | `GET /notifications/my`, `GET /notifications/unread-count`, `PUT /notifications/:id/read`, `PUT /notifications/read-all` |
| Favourites | `GET /favourites`, `GET /favourites/ids`, `POST/DELETE /favourites/:resourceId` |
| Reports | `POST /reports` |
| Analytics | `GET /analytics/dashboard`, `/analytics/recommendations`, `/analytics/demand` |
| Marketplace intelligence | `POST /intelligence/search/interpret` (public), `POST /intelligence/pricing` and `/intelligence/description` (Owner/Both JWT); all are rate limited and read-only |
| Admin | `GET /admin/summary`, `/admin/users`, `/admin/resources`, `/admin/reports`; `PUT /admin/users/:id/status`, `/admin/resources/:id/moderation`, `/admin/reports/:id` |
Errors: `{ "error": { "message", "details?" } }`.

## Manual test checklist
1. Register (Owner) → logged in. 2. Add resource (use “Find on map” or click map); check row in PostgreSQL `acrep.resources`. 3. It appears in Explore and Map. 4. Search/filter/sort; “Use my location” → distance filter. 5. Register/log in as Borrower; open detail, see busy slots. 6. Try end ≤ start → rejected. 7. Book a slot; try overlapping slot → 409. 8. Owner sees request + notification badge; Approve. 9. Borrower sees Approved, pays (simulated) → Payment history/receipt. 10. Owner “Mark completed” (only after start time). 11. Borrower reviews; second review rejected. 12. Favourite/unfavourite; Favourites page. 13. Recommendations (try keywords, budget, time window). 14. Demand analytics (forecast shows “insufficient data” until ≥20 bookings over ≥8 weeks). 15. Admin: disable user, suspend resource, resolve report. 16. Call an API route without a token → 401; as non-admin `/admin/summary` → 403. 17. Resize to mobile width: hamburger menu, forms usable.

## Phase 5 interface

The frontend now uses a responsive marketplace layout, API-driven featured listings and category links, local illustrative category images, clearer resource cards and booking details, image URL previews in the owner form, and improved dashboard and analytics presentation. Local illustrations are labelled as such; user-provided listing image URLs take precedence. The images are stored in `frontend/public/demo` and require no external image service. See `backend/tests/PHASE5_REPORT.md` for implementation and verification details.

## Status and remaining scope

The Supabase PostgreSQL application is connected in the configured development environment. Backend unit tests, frontend typecheck and production build pass locally. The live integration suite is guarded to run only with a separate test project. Payments remain simulated. Owner-defined recurring availability slots, image uploads (the form accepts image URLs), recently viewed resources, and WebSockets are not implemented; map availability uses polling. Optional external AI query parsing is documented above and was not expanded in Phase 5.

## Phase 6 marketplace intelligence

Explore can interpret everyday requests such as “Find an EV charger under ₹100 per hour in Pune” into visible category, price, rating, location, and sort filters. Users can inspect or change every filter and continue using ordinary search. The backend validates all model or local parser output before it reaches the existing parameterized resource query; no model output is executed as SQL. “Near me” asks the browser for location, and distance ranking only applies when location is available.

Recommendations use local scoring from requested filters, saved resources/categories, previous booking categories and typical prices, city, distance when supplied, ratings, completed bookings, and availability. New accounts receive a cold-start ranking from available listings and chosen filters. Explanations describe only factors that actually affected each resource. An external model, when configured, may interpret query text; it never ranks resources.

Demand analytics separates observed category, month, weekday, hour, and trend insights from the four-week moving-average baseline forecast. The forecast refuses thin history and reports its backtest error when available. Figures with seeded bookings are labelled as demonstration data. Smart price guidance reads comparable same-category listings, preferring the entered area when at least two peers exist, and uses a bounded adjustment for recent bookings. It shows the sample size, range, and demo-data flag; owners must explicitly choose a price. Add Resource can draft a description from the entered name, category, and address. The draft is editable, never saved automatically, and falls back to a grounded local template when no provider is configured or output fails validation.

All three optional provider settings belong only in `backend/.env`: `AI_BASE_URL` (the HTTPS base URL before `/chat/completions`), `AI_API_KEY`, and `AI_MODEL`. Leave them empty to use local behavior. Choose an OpenAI-compatible provider and model yourself, review its pricing and data policy, then set those three values and restart Express. The backend allows HTTP only for loopback testing, times out model calls after eight seconds, limits assistant endpoints to 30 requests per IP per 15 minutes, and falls back on errors or malformed output. If configured, natural-language text and description inputs are sent to that provider; do not enter private details you do not wish to share. No provider or paid account was configured or verified during Phase 6. See `backend/tests/PHASE6_REPORT.md` for actual checks and limitations.

For Phase 6.1 development testing, the documented Gemini OpenAI-compatible endpoint can be configured in the untracked `backend/.env` with `AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `AI_MODEL=gemini-3.5-flash-lite`, and a key from [Google AI Studio](https://aistudio.google.com/apikey) as `AI_API_KEY`. Check free-tier eligibility for your own project and do not enable billing unless you intend to use a paid tier. The application keeps all model calls on the backend, and local search/description fallback works when any setting is absent or the provider fails. See `backend/tests/PHASE6_1_REPORT.md` for the actual Phase 6.1 verification status.

## AI methods and limits

Natural language search asks the optional model for structured filters, validates the response, and passes only approved fields to parameterized SQL. Local rules handle common price, category, rating, and location phrases when the model is unavailable. The UI shows the interpreted filters before search. Listing descriptions use only owner-entered details and remain editable. Backend requests have an eight-second timeout and assistant rate limit; response labels distinguish external AI from the local fallback.

Recommendation ranking is local: it combines query/category match, favourites and booking history, city/distance when available, budget, rating, popularity, and availability. New users receive a cold-start ranking from available listings and entered preferences. Price guidance uses comparable listings in the category, prefers local peers when enough exist, then applies a bounded demand adjustment; owners choose whether to use it. Demand forecasting uses a four-week moving average only when enough booking history exists (at least 20 bookings over eight weeks). Historical charts are labelled separately from predictions, and demo-backed data is identified. These are estimates, not guarantees or autonomous decisions.

## Deployment preparation: Vercel, Render, Supabase, Gemini

No deployment is performed by this repository. Review [Render's Node/Express guide](https://render.com/docs/deploy-node-express-app), [Render health checks](https://render.com/docs/health-checks), [Vercel's Vite guide](https://vercel.com/docs/frameworks/frontend/vite), and [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres) before creating services.

1. Keep the existing Supabase project and private `acrep` schema. Use a separate migration owner credential for owner-only SQL. Use the restricted `acrep_app` URL for Express. Choose a direct connection if Render can reach Supabase over IPv6; otherwise use the session pooler on port 5432. Do not use a transaction pooler for this application.
2. Create a Render **Web Service** rooted at `backend`. Build command: `npm ci`; start command: `npm start`. Render supplies `PORT`; the app listens on it. Set health check path `/api/health` for process liveness and check `/api/ready` separately for database readiness. Set `NODE_ENV=production`, `DATABASE_URL`, a strong `JWT_SECRET`, `CORS_ORIGIN=https://<your-vercel-domain>` (add custom HTTPS origins as comma-separated exact origins), `DB_POOL_SIZE=5`, and a verified CA using `DB_SSL_CA_BASE64`. To create the base64 value locally in PowerShell, use `[Convert]::ToBase64String([IO.File]::ReadAllBytes('backend/supabase-ca.crt'))` and paste the result only into Render's secret environment settings. The backend accepts this in place of the ignored local CA file and still verifies TLS. Set `TRUST_PROXY_HOPS` only after confirming Render's proxy topology and forwarded-header handling; never guess it. Configure `AI_BASE_URL`, `AI_MODEL`, and `AI_API_KEY` only in Render if external AI is desired. Keep all secret values out of source control and screenshots.
3. Create a Vercel project rooted at `frontend`, with Vite framework preset, build command `npm run build`, and output directory `dist`. Set public `VITE_API_URL=https://<your-render-domain>` without `/api`. `frontend/vercel.json` rewrites client routes to `index.html`. Rebuild after changing `VITE_API_URL`; it is embedded into the static bundle. Never use `VITE_` for database, JWT, or Gemini credentials.
4. After deployment, check `https://<render-domain>/api/health` and `/api/ready`, then categories and resources. Open the Vercel site, sign in, test a nested resource URL by refreshing it, and verify CORS from the actual site origin. Set Render and Vercel custom domains and CORS together if domains change. Do not run the demo seed in production.

Render's free service availability and Supabase/Gemini usage limits can change; review each provider's current plan before use. Production still needs a separate staging database, shared or edge rate limiting if scaled to multiple processes, monitoring/alerts, backup and recovery rehearsal, image hosting and moderation policy, and full deployed end-to-end testing.

## Testing and project demonstration

From `backend`, run `npm ci`, `npm test`, and `npm audit`. From `frontend`, run `npm ci`, `npm run typecheck`, `npm run build`, and `npm audit`. The guarded live integration suite uses a separate test Supabase project as described above. Read-only development checks are in `backend/tests/phase5.readonly.mjs`, `phase6.readonly.mjs`, and `phase7.audit.mjs`. The bounded performance smoke is `backend/tests/phase7.perf.mjs`. Browser checks and limitations are documented in `backend/tests/PHASE7_REPORT.md`. For a project walkthrough, use `docs/PROJECT_DEMO.md`.
