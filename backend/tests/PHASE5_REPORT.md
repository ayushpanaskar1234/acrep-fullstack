# ACREP Phase 5 implementation and verification

## Scope and baseline

Phase 5 improved the existing React marketplace without changing backend routes, database schema, privileges, or records. The baseline checks passed: backend `npm test` 11/11, frontend `npm run typecheck`, and frontend `npm run build`. The baseline entry JavaScript chunk was 190.64 kB (61.43 kB gzip).

The earlier `QA_REPORT.md` and `PHASE4_REPORT.md` are historical reports. Their old test counts and privilege findings should not be read as results from this run.

## Changes made

| Area | Implementation |
|---|---|
| Shared design | Refined typography, spacing, teal palette, cards, buttons, inputs, badges, loading skeletons, focus states, and reduced-motion handling. Dialogs now initially focus a control, support Escape, keep Tab focus inside, and restore focus on close. |
| Local imagery | Added seven original, category-specific JPEG illustrations for EV chargers, parking, power tools, washing machines, printers, solar energy, and Other. `ResourceMedia` preserves a listing's own image URL, falls back to the matching local illustration, and labels illustrations. No database image fields were changed. |
| Landing | Replaced static category list with API categories and added API-driven recent listings, clear calls to action, sharing explanation, transparent recommendation explanation, and footer. No invented counts, testimonials, or impact statistics. |
| Explore | Larger image cards, responsive filter layout, mobile filter toggle, active filter chips, clear-all, category deep links, skeletons, and improved empty/error states. Existing price, status, area, sort, distance, pagination, and favourites remain. |
| Navigation | Grouped sidebar links, desktop collapse, mobile drawer, active route styling, and profile/notification header links. |
| Dashboard | Added account-type-appropriate quick actions, upcoming bookings, pending owner requests, simulated payment summary, and actual notification/recommendation data alongside existing charts and map. |
| Detail and management | Added prominent labelled imagery, clearer owner and description details, booking cost breakdown, local-date minimum, form sections, image URL preview, mobile address layout, and resource thumbnails in My Resources. Existing ownership and booking validation remain server-side. |
| Map and analytics | Map popups now show category, price, and availability; selecting a marker shows its resource card. Added a location-denial alternative, chart legends, readable labels and empty states. Forecasts and recommendations are explicitly described as statistical baseline and rule-based ranking. |
| Remaining pages | Shared styling applies to existing booking, favourites, notifications, payments, profile, and admin views. Login/registration and profile forms have better mobile layouts; payment copy continues to say simulated. |

Files changed: `README.md`; `frontend/src/index.css`; `frontend/src/components/{Layout,ResourceCard,ResourceMap,ui}.tsx`; `frontend/src/pages/{Analytics,Auth,Dashboard,Explore,Favourites,Landing,MapPage,MyResources,Payments,Profile,Recommendations,ResourceDetail,ResourceForm}.tsx`. Files added: `frontend/src/components/ResourceMedia.tsx`, seven `frontend/public/demo/*.jpg`, `backend/tests/phase5.readonly.mjs`, this report, and three local browser screenshots. The screenshots are excluded from GitHub publication. No dependency was added.

## Actual verification

| Check | Result |
|---|---|
| Backend unit tests | 11/11 passed after implementation |
| Frontend TypeScript | Passed after implementation |
| Frontend production build | Passed; entry JS 196.65 kB (63.06 kB gzip), CSS 40.56 kB (11.77 kB gzip); route splitting retained |
| Read-only local API smoke | Passed: health, readiness, seven categories, resources, detail, search, demo-account login, profile GET, dashboard, owner bookings, payments, notifications, recommendations, demand |
| Phase 4 HTTP controls | Passed read-only checks: nosniff header, X-Powered-By absent, allowed local CORS origin and rejected untrusted origin |
| Public browser | Passed: landing API categories and listings, category deep link, Explore search, detail page, map popup, registration validation |
| Browser responsive widths | Landing and Explore checked at 375, 768, 1024, and 1440 px; no horizontal overflow detected. Registration checked at 375 px. Mobile navigation and filter drawer opened successfully. |
| Booking estimate UI | Filling a two-hour window on a ₹37.5/hour listing displayed 2.00 hours and ₹75 without submitting a booking |
| Browser console | No errors observed on tested pages |
| `git diff --check` | Passed |

The seven local JPEGs total about 2.27 MB; each is roughly 259–376 kB and images below the fold use lazy loading. No external image service or new JavaScript dependency was introduced. The entry JS increase reflects the new shared UI; map and chart code remain in lazy route chunks. A formal performance or accessibility audit was not run.

## Screenshots

No baseline screenshots were captured before Phase 5. Three browser screenshots were saved locally for that phase's review and are excluded from GitHub publication.

## Limitations and remaining checks

- No isolated Supabase test project was configured. Registration submission, profile updates, booking creation/approval, resource CRUD, and admin mutations were not exercised in this phase because the instruction forbids modifying live database records. The read-only demo login and authenticated API GET requests passed; authenticated browser navigation was not exercised.
- The owner resource form's image URL preview and destructive confirmation were code-checked and built, but not exercised with an authenticated owner browser session. Image uploads still require future storage design; the existing URL field remains.
- The previously confirmed QA review comment on resource 11 still reads `QA review` in the development database. The runtime role cannot update reviews; the guarded owner SQL is at `backend/sql/postgres/manual/qa_review_comment.sql`. Phase 5 made no live data changes.
- The map still uses OpenStreetMap/Leaflet tiles and availability polling. If location permission is denied, the address search and full map remain available.
- Browser checks covered representative pages and widths, not every authenticated/admin screen or every assistive technology. A formal keyboard and screen-reader audit is still recommended.

## Phase 6 recommendations

Define the external AI provider and privacy boundary before adding any new AI calls. Keep rule-based ranking identifiable, measure any AI feature against a local baseline, and add isolated integration and browser regression tests for authenticated workflows. If image uploads are added, choose storage, size limits, content validation, and ownership rules first. Preserve the existing simulated-payment label until a real payment design is approved.

No commit or push was made.
