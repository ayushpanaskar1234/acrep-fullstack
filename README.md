# ACREP — AI-Powered Community Resource Exchange (prototype)

`backend/` Express + Supabase PostgreSQL API · `frontend/` React + TypeScript + Vite + Tailwind. The browser only calls Express. Authentication remains bcrypt + Express JWT.

## Setup on Windows 11

Requirements: Node 18+, npm, and a fresh Supabase PostgreSQL project. The original `backend/sql/schema.sql` is retained as a MySQL reference; do not run it against Supabase.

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
3. Get a PostgreSQL connection string from Supabase **Connect**. Use direct connection if your network supports IPv6; otherwise use the **session pooler** (IPv4). Set its database user to the dedicated `acrep_app` role; session pooler usernames use `acrep_app.<project-ref>`. Keep the Supabase CA certificate at `backend/supabase-ca.crt`. The backend's `pg` pool uses that CA and verifies the server certificate, including when the copied URL contains `sslmode=require`. Never put this URL in a `VITE_` variable or the frontend.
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
- **Optional AI:** set `AI_BASE_URL/AI_API_KEY/AI_MODEL` (OpenAI-compatible) to parse natural-language queries. Ranking itself is always the local scoring engine; the UI shows which engine ran.
- **Not live tracking:** the map polls availability every 30 s. Nothing tracks anyone's device.
- **Time zones:** browser local time in the UI → UTC ISO strings → PostgreSQL `TIMESTAMPTZ`. Weekday/hour analytics are UTC.

## Business rules (enforced in backend)
Cannot book own resource · end > start, start in future, 30 min–24 h · resource must be `Available` · overlap with Pending/Approved rejected (transaction + row lock) · approval re-checks conflicts · cancel: Pending anytime, Approved ≥2 h before start · complete only after start · review only by borrower of a Completed booking, one per booking · payment only after approval, one per booking · admin role only via DB (`users.role`).

## API (base `/api`, JWT `Authorization: Bearer …`)
| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET/PUT /auth/me` |
| Categories | `GET /categories` |
| Resources | `GET /resources` (q, category_id, min_price, max_price, availability, location, lat, lng, radius_km, sort, page), `GET /resources/mine`, `GET /resources/:id`, `GET /resources/:id/similar`, `GET /resources/:id/availability`, `POST /resources`, `PUT /resources/:id`, `PUT /resources/:id/availability`, `DELETE /resources/:id` |
| Bookings | `POST /bookings`, `GET /bookings/my`, `GET /bookings/owner`, `GET /bookings/:id`, `PUT /bookings/:id/status` {Approved\|Rejected}, `PUT /bookings/:id/complete`, `PUT /bookings/:id/cancel` |
| Payments | `POST /payments` (simulated), `GET /payments/my`, `GET /payments/received` |
| Reviews | `POST /reviews`, `GET /reviews/resource/:id` |
| Notifications | `GET /notifications/my`, `GET /notifications/unread-count`, `PUT /notifications/:id/read`, `PUT /notifications/read-all` |
| Favourites | `GET /favourites`, `GET /favourites/ids`, `POST/DELETE /favourites/:resourceId` |
| Reports | `POST /reports` |
| Analytics | `GET /analytics/dashboard`, `/analytics/recommendations`, `/analytics/demand` |
| Admin | `GET /admin/summary`, `/admin/users`, `/admin/resources`, `/admin/reports`; `PUT /admin/users/:id/status`, `/admin/resources/:id/moderation`, `/admin/reports/:id` |
Errors: `{ "error": { "message", "details?" } }`.

## Manual test checklist
1. Register (Owner) → logged in. 2. Add resource (use “Find on map” or click map); check row in PostgreSQL `acrep.resources`. 3. It appears in Explore and Map. 4. Search/filter/sort; “Use my location” → distance filter. 5. Register/log in as Borrower; open detail, see busy slots. 6. Try end ≤ start → rejected. 7. Book a slot; try overlapping slot → 409. 8. Owner sees request + notification badge; Approve. 9. Borrower sees Approved, pays (simulated) → Payment history/receipt. 10. Owner “Mark completed” (only after start time). 11. Borrower reviews; second review rejected. 12. Favourite/unfavourite; Favourites page. 13. Recommendations (try keywords, budget, time window). 14. Demand analytics (forecast shows “insufficient data” until ≥20 bookings over ≥8 weeks). 15. Admin: disable user, suspend resource, resolve report. 16. Call an API route without a token → 401; as non-admin `/admin/summary` → 403. 17. Resize to mobile width: hamburger menu, forms usable.

## Status
The PostgreSQL source migration is implemented. Backend unit tests, frontend typecheck and production build pass locally. Live Supabase database integration and the end-to-end flows above still require a configured project and runtime role. Do not treat local unit checks as evidence that SQL migrations and runtime queries have been exercised against Supabase.
## Not implemented
Owner-defined recurring availability slots (bookings use free time ranges + busy-slot display) · recently-viewed list · image upload (URL only) · rate limiting/helmet · automated API/integration and UI tests · WebSockets (polling is used).
