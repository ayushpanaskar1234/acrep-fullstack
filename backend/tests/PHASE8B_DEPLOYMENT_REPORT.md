# ACREP Phase 8B: Render backend deployment

Status: **deployed and verified for the backend-only demonstration** on 2026-12-24. Public API: **https://acrep-api-ayushpanaskar1234.onrender.com**. Render reported the service live and the live smoke passed. No commit, push, application database write, migration, seed, Vercel deployment, or paid Render instance was performed in this phase.

## Source and settings reviewed

- Repository: `https://github.com/ayushpanaskar1234/acrep-fullstack`; local and remote `main` both point to `fcc290081a597de6125802b575175c84a7aa9865` at review time. Working tree was clean before this report was added.
- Existing project documentation: root `README.md`, `backend/tests/PHASE7_REPORT.md`, and `backend/tests/PHASE7_1_REPORT.md`.
- Backend entry: `backend/src/index.js` reads `PORT` via `backend/src/config.js`, and `app.listen(config.port)` uses Node's unspecified bind address. It exposes `/api/health` for process liveness and `/api/ready` for a read-only database query.
- `backend/package.json`: Node `>=20`, production start `npm start` (`node src/index.js`). The backend requires no build transpilation.
- `backend/src/db.js`: PostgreSQL pool uses the private `acrep` search path, a trusted PEM CA, and `rejectUnauthorized: true`. Render must provide `DB_SSL_CA_BASE64`, because the local CA file is ignored and not in Git.
- CORS requires explicit HTTPS origin values under `NODE_ENV=production`. Authentication requires a strong `JWT_SECRET` of at least 32 characters. AI settings are backend-only.

## Deployed Render service

| Setting | Value |
| --- | --- |
| Service | Web Service, Native runtime / Node.js |
| Repository | `ayushpanaskar1234/acrep-fullstack` (connect existing GitHub repository) |
| Branch | `main` |
| Target commit | `fcc290081a597de6125802b575175c84a7aa9865` |
| Root directory | `backend` |
| Region | Frankfurt (EU Central) |
| Instance | Free, $0/month, one instance |
| Build | `npm ci` |
| Start | `npm start` |
| Health check path | `/api/health` |
| Auto deploy | Off, to keep subsequent Git pushes from automatically changing this service |
| Pre-deploy command | None; do not run migrations or seed |

Render service name: `acrep-api-ayushpanaskar1234`. The saved service settings showed the last successfully deployed commit as the exact target SHA, and the build log confirmed checkout of that SHA and `npm ci`. Render reported **Build successful** and **Your service is live**. The service's Dashboard URL is `https://dashboard.render.com/web/srv-dcmi8pvlot8c739strt0`.

## Environment variables for the Render dashboard

| Variable | Value / action |
| --- | --- |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `24.22.1` (the locally tested Node version; explicitly pin instead of relying on Render's changing default) |
| `DATABASE_URL` | Existing restricted `acrep_app` PostgreSQL URL, entered privately; use the working Supabase Session pooler if the direct endpoint is not reachable from Render |
| `JWT_SECRET` | New strong random production secret, entered privately; at least 32 characters and sufficient entropy |
| `CORS_ORIGIN` | `https://acrep-api-ayushpanaskar1234.onrender.com` for this backend-only phase; replace or append the exact HTTPS frontend origin when the frontend is deployed |
| `DB_SSL_CA_BASE64` | Base64 of the locally trusted Supabase CA PEM; paste only into Render's environment settings |
| `DB_POOL_SIZE` | `5` for one instance |
| `TRUST_PROXY_HOPS` | `0` initially; do not trust unverified forwarded headers. Confirm Render's proxy path/header handling before changing it |
| `AI_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` |
| `AI_API_KEY` | Existing Gemini key, entered privately; confirm the project remains on an allowed free tier |
| `AI_MODEL` | `gemini-3.5-flash-lite`, matching the current local configuration; confirm it remains available to the project's Gemini account |

Do not set `PORT` manually: Render supplies it. Do not set `DEMO_PASSWORD`, seed flags, migration commands, or any `VITE_` frontend variable on the backend. Do not import the entire local `.env` because it includes local-only settings.

The ignored local `backend/supabase-ca.crt` can be encoded in a local PowerShell session from the project root without printing it to the terminal:

```powershell
Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes('backend/supabase-ca.crt')))
```

Paste the clipboard value into Render's `DB_SSL_CA_BASE64` setting, then clear the clipboard. The CA is a public trust anchor; the database URL, JWT secret, and AI key must be handled as secrets. TLS validation remains enabled in code.

## Actual checks before deployment

- `npm test` in `backend`: **19 passed, 0 failed**.
- `node tests/phase7.audit.mjs` using the current private local configuration: **passed**. Runtime role `acrep_app`; 9 users, 11 resources, 42 bookings, 37 payments, 13 reviews, 15 notifications. Zero checked self-bookings, invalid payments or reviews, duplicate payments, active overlaps, and QA cleanup markers. The role lacks user-role writes, user deletion, and schema creation. TLS was encrypted and certificate-authorized. This directly verified the local connection before deployment; live Render readiness was checked separately below.
- `.env` and local CA are ignored by Git. The checked-out and remote `main` SHA both matched the requested commit.
- The live Render checks below were performed after this local baseline.

## Render dashboard preparation after approval

The signed-in Render dashboard showed the existing ACREP GitHub repository as a selectable source. The form was configured with branch `main`, Node runtime, root `backend`, Frankfurt region, `npm ci`, `npm start`, **Free $0/month** compute, `/api/health` health check, and Auto-Deploy **Off**. Nonsecret environment values were entered by the assistant. The user entered `DATABASE_URL`, `JWT_SECRET`, `DB_SSL_CA_BASE64`, and `AI_API_KEY` privately; the assistant verified only that those fields were populated, without printing their values. The approved Deploy action created the service. Saved settings subsequently confirmed Free compute, Frankfurt, the repository and branch, root, build/start commands, health path, target commit, Auto-Deploy **Off**, and an empty pre-deploy command. Render's `PORT` was not overridden.

## Actual live verification

The first direct HTTPS checks returned HTTP 200 for `/api/health` (`ok: true`), `/api/ready` (`ok: true`), `/api/categories` (**7** items), and `/api/resources` (**11** items). The follow-up `node tests/phase8b.live.mjs` run exited **0** and returned `status: PASS`. It made read-only database requests, ordinary login requests, and three external AI requests; it did not register, create, edit, delete, seed, or migrate application records.

| Check | Observed result |
| --- | --- |
| Health and readiness | Both HTTP 200 with `ok: true` |
| Public catalogue | Seven categories, 11 resources; resource detail and name search succeeded |
| Authentication | Demo owner login and `/api/auth/me` succeeded; invalid password and invalid JWT both returned HTTP 401 |
| Recommendations | HTTP 200, six results; `local-scoring + LLM query parsing`, interpretation source `external-ai` |
| Natural-language search | EV charger / ₹100 / Pune query returned validated filters; source `external-ai` |
| Description generation | Authenticated request returned an editable draft; source `external-ai` |
| Smart pricing | HTTP 200; source `local-comparables`, sufficient comparable data |
| Demand insights | HTTP 200; `historical_bookings` was numeric |
| CORS | Allowed exact Render HTTPS origin was echoed; untrusted origin received no allow-origin header |
| Security headers | `X-Content-Type-Options: nosniff` and HSTS present; `X-Powered-By` absent |
| Deployed source | Render build checked out `fcc290081a597de6125802b575175c84a7aa9865` from `main`; `npm ci` build succeeded |

Gemini's external result was verified for search, description, and recommendation query interpretation; the ranking engine itself remained local scoring. No provider text, password, key, JWT, or database URL was printed by the test. The live checks prove that Render can query the existing Supabase database through the deployed `pg.Pool`. The deployed code requires a PEM CA and `rejectUnauthorized: true`, so a successful database query through this code path is evidence that certificate validation succeeded. A separate `pg_stat_ssl` diagnostic from inside Render was unavailable on the Free plan; the earlier local audit directly verified encrypted, certificate-authorized TLS and restricted role `acrep_app`.

The newly added `tests/phase8b.live.mjs` is a reusable read-only smoke harness for this deployment. It uses the ignored local demo password for login, prints only aggregate outcomes and AI source labels, and requires an HTTPS `onrender.com` target. It is local and uncommitted.

## Known limitations / blockers

- The final frontend HTTPS origin does not exist in this backend-only phase, so end-to-end browser CORS verification must wait for frontend deployment.
- Render's exact trusted proxy hop count and forwarded-header sanitization have not been verified. With `TRUST_PROXY_HOPS=0`, the in-process rate limiter may treat clients behind a Render proxy as one IP; do not claim production-grade client identity or distributed rate limiting. A single Free instance also sleeps when idle and is unsuitable for availability-critical production use.
- The existing Phase 7/7.1 reports list further production blockers: isolated staging database, shared or edge rate limiting when scaled, monitoring/alerts, backup recovery rehearsal, and full deployed end-to-end tests. Payments remain simulated.

## Official references

- Render Web Services: https://render.com/docs/web-services
- Render Node.js version: https://render.com/docs/node-version
- Render environment variables: https://render.com/docs/configure-environment-variables
- Render health checks: https://render.com/docs/health-checks
- Render deploys and exact-commit deployment: https://render.com/docs/deploys
- Render Free plan limits: https://render.com/docs/free
- Render regions: https://render.com/docs/regions
- Express proxy trust: https://expressjs.com/guide/behind-proxies/
