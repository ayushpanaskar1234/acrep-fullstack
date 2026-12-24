# Phase 8C — Vercel frontend deployment

## Status

User approved creating and deploying one Vercel Hobby project. The project was created from the target commit and serves the frontend at `https://acrep-fullstack.vercel.app`. Public HTTP and isolated Chrome browser checks passed, with one confirmed natural-language search timing bug described below. Render allows the exact production origin. No database records, backend settings, commits, or remote files were changed by this agent during this phase.

## Deployment configuration

| Setting | Value |
| --- | --- |
| Vercel account plan | Hobby (observed in signed-in dashboard) |
| Git repository | `ayushpanaskar1234/acrep-fullstack` |
| Production branch | `main` |
| Target commit | `fcc290081a597de6125802b575175c84a7aa9865` |
| Framework | Vite |
| Root directory | `frontend` |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Production environment variable | `VITE_API_URL=https://acrep-api-ayushpanaskar1234.onrender.com` |
| Backend | `https://acrep-api-ayushpanaskar1234.onrender.com` |
| Frontend | `https://acrep-fullstack.vercel.app` |
| SPA routing | `frontend/vercel.json` rewrites paths to `/index.html` |

Only the public backend origin belongs in the frontend environment. Do not add database credentials, JWT secrets, or AI provider keys to Vercel frontend variables. Render now allows the exact stable production frontend origin in CORS.

## Readiness checks actually run

- Local Git `main` and `origin/main` match the target commit.
- `frontend` has a package lockfile and Node.js `>=20` engine requirement.
- `npm run typecheck`: passed.
- `npm run build` with production `VITE_API_URL`: passed; Vite 6.4.6 transformed 2,008 modules and built in 4.55 seconds.
- Built `dist` contained the public Render origin. Scan of 36 built assets found no matches for database URL, JWT secret, AI API key, Google API key prefix, or private key patterns, and no `http://localhost:5000` occurrence.
- Local `frontend/.env` and `dist` are ignored by Git. `frontend/.env.example` is sanitized and tracked.
- Vercel account was observed signed in on a Hobby plan. The project form showed `main`, `frontend`, Vite, the expected command overrides, and Production-only `VITE_API_URL` before deployment. The deployment log referenced commit `fcc290081a597de6125802b575175c84a7aa9865`.

## Live HTTP checks actually run

- `https://acrep-fullstack.vercel.app/` returned HTTP 200 with the ACREP title.
- Direct requests to `/explore`, `/map`, `/resources/1`, and `/login` returned HTTP 200 with the SPA document. This verifies server routing, not interactive rendering.
- Render `/api/health` and `/api/ready` each returned HTTP 200 and `{ "ok": true }`.
- Render `/api/categories` returned seven categories. Category-filtered listing counts were EV Chargers 2, Parking 2, Power Tools 3, Washing Machines 1, Printers 1, Solar Energy 1, Other 1. `/api/resources` returned 11 total listings.
- First public resource detail matched the list ID; similar resources returned two items. Conventional `q=charger` search returned two items. A Pune-area 10 km radius query returned nine items.
- Read-only natural language search request for an EV charger under ₹100/hour in Pune returned `source=external-ai` with category `EV Chargers`, maximum price 100, and location `Pune`. This verifies the external AI response on the deployed backend, not browser rendering.
- Authenticated API checks used an existing `Both` demo account and its local private password in memory. Login returned a token without writing records. Dashboard returned metrics; personalized recommendations returned six locally scored items with explanations; demand analytics returned seven category rows and a forecast marked sufficient with demo data included; smart pricing returned a local comparable suggestion; Gemini description generation returned an editable external-AI description (115 characters). The test avoided notification endpoints, which can generate reminders.
- The Vercel entry JavaScript and CSS returned HTTP 200 with the expected MIME types. The JS contained the public Render origin, no `localhost:5000`, and no matches for database URL, Google API key prefix, private key, or secret variable-name patterns in that asset.
- Frontend HTTPS response included HSTS. No CSP, `X-Frame-Options`, or `Referrer-Policy` header was observed. The Render API responses included HSTS and CSP.
- Initially, requests from `https://acrep-fullstack.vercel.app` did not receive CORS headers. On a later check, Render returned `Access-Control-Allow-Origin: https://acrep-fullstack.vercel.app`; a POST preflight returned HTTP 204 and allowed `content-type`. This verifies CORS configuration for the stable production origin, although public API checks above used direct HTTPS requests and do not prove interactive browser rendering.
- The user's screenshot showed `https://acrep-fullstack-2ak34jv6u-ayushpanaskar1234.vercel.app`, a deployment-specific Vercel address, with category/listing failures. Render did not allow that different origin. The stable production address should be used. An unauthenticated HTTP request to the deployment-specific address returned Vercel's login page, while the stable address returned the ACREP app.
- After opening the stable production address in Brave, the user confirmed that category cards and resource listings appeared. This is user-reported interactive verification of those two landing-page sections, not an agent-controlled browser test.

## Public site browser review

The user separately approved local browser automation after cursor control became unavailable. Tests ran against the stable production URL in an isolated headless Chrome profile, without login or database writes.

- Landing page rendered seven category cards and three featured listings. All seven category illustrations loaded when scrolled into view.
- Explore rendered 11 listing cards. Each of the seven category links loaded its expected count: 2, 2, 3, 1, 1, 1, 1. All 11 listing illustrations loaded when scrolled into view.
- Conventional search for `charger` returned two listings. Maximum price ₹30 returned four listings, sorted ascending at ₹15, ₹20, ₹25, and ₹30. An unmatched search showed the empty state, and Clear filters restored 11 listings.
- Natural-language search displayed the external AI explanation. In three runs after category options loaded, it set EV Chargers, ₹100 maximum, and Pune correctly. The early-submit bug below was confirmed separately.
- A resource detail page rendered its description, reviews section, booking form, map, and similar resources. No booking was submitted.
- The map rendered 11 markers, and selecting a marker displayed its popup and listing card. Map/List switching displayed 11 list cards.
- Direct navigation and refresh worked for `/explore`, `/map`, a resource detail page, `/login`, and `/register`.
- At 1440 px desktop, 768 px tablet, and 390 px mobile, landing, Explore, Map, and resource detail pages showed no document-level horizontal overflow. Mobile navigation opened. Desktop and mobile screenshots were visually inspected.
- Simulated location permission grant with a synthetic Pune coordinate enabled distance filtering. Permission denial displayed the message that address search still works. No real device location was accessed.
- A simulated 3.5-second API delay displayed loading skeletons and eventually loaded category and listing content. Simulated API failures showed two retry buttons; retry recovered the content. An actual Render Free cold start was not observed.
- Browser console and page-error listeners recorded zero errors during the main public flow. Some `net::ERR_ABORTED` requests were caused by the test rapidly navigating between routes before requests completed; the affected pages loaded successfully on settled checks.

The user chose to keep remaining checks read-only and skip signed-in browser flows. `frontend/src/components/Layout.tsx` polls `/api/notifications/unread-count` after login, and `backend/src/routes/notifications.js` can generate booking reminder notifications during that GET. The completed authenticated API checks above avoided those endpoints and did not write records; no further signed-in checks will be run.

## Confirmed issue

**Medium — Explore can discard the AI-selected category when interpretation finishes before categories load.** `frontend/src/pages/Explore.tsx` maps the AI response category through `cats.data?.items` at submit time. In a controlled browser reproduction, the AI response contained `EV Chargers`, but the category select stayed blank before and after the delayed category list arrived (eight options were eventually present). With the list loaded first, three runs correctly selected category ID 1. A cold backend or fast user submission can therefore broaden a natural-language search unexpectedly. Recommended fix: retain the validated category name until category data arrives, then resolve the ID; alternatively disable Interpret search until categories load. No application source change was made during this review.

## Pending verification

Signed-in browser flows, notifications, and owner forms were skipped at the user's request. A genuine Render Free cold start and behaviour in the user's own browser across all viewports were not observed; the isolated Chrome tests and simulated latency do not establish those outcomes.

## Current blockers and limitations

- The deployment-specific Vercel address in the screenshot is a different origin and is not in Render's CORS list. Use `https://acrep-fullstack.vercel.app` as the production website address; avoid adding one-off deployment URLs to `CORS_ORIGIN` because they change with deployments.
- Cursor-based computer control became unavailable during deployment. Public interactive checks were completed with separately approved isolated Chrome automation. Signed-in UI flows remain untested in this phase.
- No production website CSP, frame-protection, or referrer-policy response header was observed. This is a deployment hardening item; do not infer security controls from the backend's headers.
- Render Free cold-start user experience was not observed in a browser. Source has loading and retry states, but the live behavior remains unverified.

## Local files added

- `backend/tests/PHASE8C_DEPLOYMENT_REPORT.md` — this report.
- `backend/tests/phase8c.live.mjs` — repeatable read-only authenticated API checks; reads the existing local `DEMO_PASSWORD` at runtime and never prints credentials or tokens.

Both files remain local and untracked. No commit or push was made.

## References

- [Vercel Vite guide](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel monorepo root directory](https://vercel.com/docs/monorepos)
- [Vercel Git deployment](https://vercel.com/docs/git)
- [Vercel project configuration and rewrites](https://vercel.com/docs/project-configuration/vercel-json)
