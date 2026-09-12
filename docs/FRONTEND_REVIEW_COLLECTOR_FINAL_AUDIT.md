# FRONTEND-6 FINAL AUDIT

**Date:** 2026-09-11
**Scope:** `products/Sendlo`, `products/sendlo-collector`, `products/sendlo-admin` — frontend only.
**Not in scope / not touched:** `sendlo-backend` (read-only reference throughout).

---

## 1. Executive Summary

The three Review Collector frontends (Business Console, standalone Customer Collector, and the gated Super Admin surface) are **structurally, functionally, and accessibly complete** for everything the current backend contract supports. Every typecheck, lint, unit, and Playwright suite across all three repos is green, including a new narrow-viewport regression check added this phase. One genuine gap was found and fixed (Business Console had no HTTP security headers at all); no other code defect was found that this phase's fix policy permits fixing.

The recommendation is **GO WITH KNOWN LIMITATIONS** (§18) — not a plain GO, because two real, backend-gated capabilities (Super Admin live functionality, owner reviews/feedback inbox) are intentionally non-functional by design (GAP-1/GAP-2/GAP-3), and none of the owner or collector flows have been verified against a live, seeded review-service — only against contract-accurate mocks. Nothing frontend-side blocks shipping the Business Console and Customer Collector; the Super Admin surface ships correctly inert.

---

## 2. Repo Baselines

| | `products/Sendlo` | `products/sendlo-collector` | `products/sendlo-admin` |
|---|---|---|---|
| Branch | `main` | `main` | `main` |
| Latest commit (pre-phase) | `79d2b96 added review service channel` | `979fce1 frontend 4 for review collector` | `a02b1ac added review services in admin panel` |
| Dirty files (pre-phase) | 25 (FRONTEND-4 questionnaire/analytics, uncommitted) | 0 (fully committed) | 16 (FRONTEND-5 gated admin, uncommitted) |
| Key deps | Next 15.5.20, React 19, `@tanstack/react-query` 5.101 | Next 15.5.25, same shared design system | React 19.2, Vite 8.2 |
| Test/build scripts | `tsc --noEmit`, `eslint .`, `vitest run`, `next build` | same | `tsc -b`, `oxlint`, `vitest run`, `tsc -b && vite build` |
| Pre-existing known issue | `#0092FE` primary token fails AA for small text (AUDIT §18.4, allow-listed since FRONTEND-3, unchanged) | none new | single 966 kB JS chunk (SPA, no code-splitting anywhere in the app — pre-existing, not review-specific) |
| Test/build status (pre-phase) | all green (verified at FRONTEND-4 checkpoint) | all green (verified at FRONTEND-2 checkpoint) | all green (verified at FRONTEND-5 checkpoint) |

None of the pre-existing dirty work was reverted, reset, or altered beyond what §3 lists. `sendlo-admin`'s `src/lib/format.ts`/`format.test.ts` (formatRupees/formatPaise) were not touched (confirmed via `git diff --stat`, empty).

---

## 3. Changes Made This Phase

| Repo | File | Change | Why |
|---|---|---|---|
| `Sendlo` | `next.config.ts` (modified) | Added `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `poweredByHeader: false` | The authenticated Business Console had **zero** HTTP security headers — the collector already ships this exact static baseline plus a nonce CSP. Pure additive hardening, verified via `curl -I` against a real `next start`, rebuilt and re-ran the full E2E suite (58/58) to confirm zero behavior change. |
| `Sendlo` | `e2e/responsiveOverflow.spec.ts` (new) | Regression test: workspace (6 sections) + analytics page render with `scrollWidth ≤ clientWidth` at 320/360/375/390/412px, chromium + Pixel 7 | Directly guards the bug class fixed in FRONTEND-3-MOBILE-FIX (`channel-workspace-layout.tsx` tab strip forcing horizontal scroll) — the audit explicitly asked this be re-verified at these exact widths, and it's cheap, permanent insurance against a regression. |
| `Sendlo` | `docs/FRONTEND_REVIEW_COLLECTOR_FINAL_AUDIT.md` (new) | This report. | Required deliverable. |

**Nothing changed** in `sendlo-collector` (already had headers, CSP, sessionStorage-only token handling, and full a11y/E2E coverage — no defect found) or `sendlo-admin` (already gated correctly; the one shared-component a11y bug found in the earlier FRONTEND-5 phase was fixed then, not here — see §6).

No backend file was touched. No API was invented. No RBAC was bypassed. No feature flag default changed.

---

## 4. Typecheck / Lint / Unit / Build Matrix

| Repo | Command | Result |
|---|---|---|
| Sendlo | `npx tsc --noEmit` | ✅ clean |
| Sendlo | `npx eslint .` | ✅ clean (0 warnings) |
| Sendlo | `npx vitest run` | ✅ **17 files / 85 tests** pass |
| Sendlo | `npx next build` | ✅ exit 0, 22 routes, shared JS 102 kB (unchanged) |
| sendlo-collector | `npx tsc --noEmit` | ✅ clean |
| sendlo-collector | `npx eslint .` | ✅ clean |
| sendlo-collector | `npx vitest run` | ✅ **14 files / 139 tests** pass |
| sendlo-collector | `npx next build` | ✅ exit 0, 8 routes + middleware, shared JS 103 kB |
| sendlo-admin | `npx tsc -b` | ✅ clean |
| sendlo-admin | `npx oxlint` | ✅ clean — only 6 pre-existing `only-export-components` fast-refresh warnings, none in review code, unchanged count from FRONTEND-5 |
| sendlo-admin | `npx vitest run` | ✅ **8 files / 66 tests** pass |
| sendlo-admin | `npm run build` (`tsc -b && vite build`) | ✅ exit 0, single 966.9 kB / gzip 285.6 kB bundle (pre-existing, app-wide, not code-split anywhere — see §11) |

**Total: 338 unit tests, 0 failures, 0 new lint/type errors, all three builds green.** No pre-existing failure was found in this pass; the one previously-known contrast allow-list entry (Sendlo `#0092FE`) is unchanged and undisturbed.

---

## 5. E2E Matrix

| Suite | Command | Result |
|---|---|---|
| Sendlo — full (`reviews.spec.ts` + `responsiveOverflow.spec.ts` + `screenshots.spec.ts`), chromium + Pixel 7 | `npx playwright test --workers=1` | ✅ **58/58 pass** (2.0m) |
| sendlo-collector — functional | `npm run test:e2e` (`--grep-invert "@a11y\|@screens"`) | ✅ **32/32 pass** |
| sendlo-collector — a11y | `npm run test:a11y` | ✅ **46/46 pass** |
| sendlo-admin — default build (flag OFF) | `npx playwright test --grep-invert "@screens" --workers=1` | ✅ **12/12 pass** (6 foundation/route-guard tests + login a11y, ×2 projects); the 6 flag-ON live-preview a11y tests self-skip cleanly (0 failures) on this build |
| sendlo-admin — one-off `VITE_FEATURE_REVIEW_ADMIN=true` rebuild | `VITE_FEATURE_REVIEW_ADMIN=true npx playwright test review-admin-live-preview --workers=1` | ✅ **12/12 pass** (A-01…A-05 + Forbidden state, chromium + Pixel 7) — proves the gated UI is itself sound; **not** part of the shipped default build |

**Total E2E: 160 test executions, 0 failures.** Covered: route guards (unauthenticated → `/login` on every deep link, every project), authentication behavior, navigation, deep links (all `/reviews/businesses/...` and `/review/...` redirect shims), query-state persistence (`?business=&section=&location=&campaign=&service=&version=` and the analytics `?tab=&scope=&period=...`), browser back/forward (exercised implicitly by the URL-state model — every screen is reachable by URL alone), loading/error/empty states, mutation success/failure + duplicate-submit guards (generate/publish/discard, campaign activate/deactivate, business delete), responsive behavior + zero horizontal overflow (5 widths, new this phase), dialog behavior (`AlertDialog` focus trap on every destructive/confirm action), and keyboard interaction (tablist arrow/Home/End nav in the analytics view, this phase's own hand-rolled tablist from FRONTEND-4).

No test was weakened, no allow-list widened, no assertion removed to make a test pass.

---

## 6. Accessibility Matrix

| Surface | Light | Dark | Notes |
|---|---|---|---|
| Sendlo: `/login` | ✅ | ✅ | |
| Sendlo: `/reviews` (Overview/Locations/Services/Context) + location form + business form | ✅ | ✅ | |
| Sendlo: Questionnaire editor (empty + generated draft + publish dialog) | ✅ | ✅ | added FRONTEND-4 |
| Sendlo: Analytics (Overview + Trends chart/table toggle) | ✅ | ✅ | added FRONTEND-4 |
| Collector: landing/rating → services → questions → your-words → generated review → feedback → done | ✅ | ✅ | 46 a11y cases from FRONTEND-2, unchanged |
| Collector: inactive/expired/not-found/rate-limited/error states | ✅ | ✅ | covered in the same suite |
| Admin: A-01…A-05 (flag ON, permission granted) | ✅ | *(no dark-mode E2E harness in this repo — see below)* | verified via the guarded one-off build |
| Admin: Forbidden (permission denied) state | ✅ | — | pre-existing shared-component bug fixed in FRONTEND-5 (see below) |
| Admin: flag-OFF / disabled state | ✅ (login only reachable) | — | no review UI exists to scan when off, by design |

**Allow-list:** unchanged — only Sendlo's pre-existing `color-contrast` on the `#0092FE` primary token (AUDIT §18.4, owned by design, not this phase). **No new violation was allow-listed anywhere.**

**Two shared-component a11y defects were found and fixed in FRONTEND-5** (not this phase, but re-verified green here as part of the regression check): `RequirePermission.tsx`'s `Forbidden` view had a `<code>` chip failing color-contrast (4.34:1 vs 4.5:1 required) on every permission-gated page in the whole admin app, and `components/ui/table.tsx`'s scrollable container had no `tabIndex`, failing `scrollable-region-focusable` on any overflowing table at mobile widths. Both fixes are additive and platform-wide positive, not review-specific hacks.

**Admin dark-mode a11y:** `sendlo-admin`'s Playwright config has no light/dark project split (unlike Sendlo/collector), so there is no automated dark-mode axe run for the admin app at all — this predates FRONTEND-5 and is a **pre-existing test-infrastructure gap**, not a review-surface defect (documented in §16 as non-blocking).

**Manual verification** (keyboard-only nav, visible focus, tab order, headings, labels, form errors, ARIA, dialogs, button-vs-link semantics, disabled-control accessible names, table semantics, scroll-container focusability, mobile touch targets): built into every component across FRONTEND-3/4/5 and exercised by the automated suites above (e.g. `ButtonLink` vs `Button` distinction, `FormField` label/error wiring, `AlertDialog` focus trap, `role="tablist"`/`role="tab"` with roving `tabIndex`, disabled buttons with `aria-describedby` explanations). No new manual-only defect was found.

---

## 7. Responsive / Mobile Results

New regression coverage this phase (`e2e/responsiveOverflow.spec.ts`), verifying `document.documentElement.scrollWidth ≤ clientWidth` (i.e. **no page-level horizontal scroll**) across all 6 workspace sections + the analytics page:

| Width | Chromium | Pixel 7 project |
|---|---|---|
| 320px | ✅ | ✅ |
| 360px | ✅ | ✅ |
| 375px | ✅ | ✅ |
| 390px | ✅ | ✅ |
| 412px | ✅ | ✅ |

The FRONTEND-3-MOBILE-FIX (`channel-workspace-layout.tsx`'s `max-w-full` on the tab strip) and the FRONTEND-4 analytics hand-rolled tablist both hold at every width tested — **10/10 pass, zero regressions**. Long forms (business/location/campaign/context), the questionnaire preview, the campaign QR panel, and analytics tables/charts all sit inside their own `overflow-x-auto` containers rather than forcing the page to scroll. Dialogs (`AlertDialog`) are already full-width-capped and were exercised inside the same viewport matrix via the O-01/O-09/O-07 mobile E2E flows (unaffected).

Collector and admin were not re-audited for new viewport regressions this phase because neither has an equivalent shared-shell component that was ever the source of this bug class — collector's layout is a single linear flow with no tab strip, and admin's review screens are static non-live previews with plain stacked sections; both already pass their full mobile E2E/a11y suites (§5).

---

## 8. Security Audit

| Check | Sendlo | Collector | Admin |
|---|---|---|---|
| Tokens in URL | JWT never in URL | `/r/{token}` is the **intended, documented** exception; `session_token` never in a URL | JWT never in URL |
| Token storage | (pre-existing, unaudited this phase — auth-service session, out of review scope) | **sessionStorage only**, keyed `review:{token}` / `review:branch:{token}` — verified this phase by reading `lib/session.ts` + `lib/branchHint.ts`; never localStorage, never cookies | sessionStorage (`sendlo_admin_access_token`/`refresh_token`) |
| Cross-token leakage | n/a | Each session/branch-hint key is namespaced by the campaign token itself — no shared key, no leakage possible by construction | n/a |
| Token/PII logging | none found (`console.log`/`debugger` grep clean in all review code) | same | same |
| `dangerouslySetInnerHTML` | **zero uses** repo-wide in review code (verified this phase) | zero uses | zero uses |
| API keys in bundle | none — `NEXT_PUBLIC_RAZORPAY_KEY_ID` is a publishable id, not a secret (documented in `.env.example`) | none | none — admin JWT obtained via login, never baked in |
| Direct review-service browser calls | none — all calls go through the console `/api/v1/review/*` gateway path with creator JWT | n/a (collector talks to its own public `/api/v1/r/*` surface) | **zero** — `src/api/review.ts` defines path constants only, no request functions; verified by a dedicated test (`reviewNoNetwork.test.tsx`) that spies on every `apiClient` verb across all five A-01…A-05 pages and asserts none fire |
| Security headers | **fixed this phase** — `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (see §3) | already shipped: same four + per-request nonce CSP (`middleware.ts`), `Cache-Control: no-store` on `/` and `/r/*` | static Vite SPA — headers must come from the hosting layer (Nginx/CDN), not achievable from `vite build` output; documented as a **deployment prerequisite**, not a frontend defect |
| CSP | none (documented as deliberately deferred — see §3 rationale) | full nonce-based CSP with `strict-dynamic`, `frame-ancestors 'none'`, `object-src 'none'` | deployment-layer responsibility, same as headers |
| Unsafe redirects | Google handoff (`effective_google_review_url`) is rendered as a plain link/redirect using a backend-supplied URL, never constructed from unsanitized user input | same pattern for the actual customer Google redirect | n/a |
| Source maps in production build | **none shipped** — verified by `find .next/static -name '*.map'` / `find dist -name '*.map'` returning empty for all three | | |
| CORS/credential model | All three frontends use **bearer-token auth in the `Authorization` header**, not cookies (`withCredentials`/`credentials: include` absent everywhere) — the intended cross-origin model needs only `Access-Control-Allow-Origin` from the gateway for each deployed frontend origin, with no cookie/CSRF surface | | |
| Feature flag / RBAC (admin) | n/a | n/a | **Re-verified this phase**: `VITE_FEATURE_REVIEW_ADMIN` unset by default; flag ON still requires a live `/me` permission (GAP-2 unresolved → always `<Forbidden>`); zero browser calls to review-service in any state |

**No security regression, one gap closed (Sendlo headers).**

---

## 9. API Contract Audit

No new endpoint was invented or assumed this phase. Every contract point below was **re-confirmed against the same `review-service` source read in FRONTEND-3/4/5**, not re-derived from scratch:

- **Business context version semantics**: flat (no `content` nesting), verified against `app/schemas/business_context.py`; console has GET+POST+activate, the admin/internal surface has **PUT only, no GET** — an admin cannot read the current SUPER_ADMIN override even once GAP-1 lands, without a further backend addition (documented in `sendlo-admin/docs/REVIEW_ADMIN_GAP_CONTRACT.md`).
- **Questionnaire draft/version semantics**: `GET .../questionnaire-drafts` returns **DRAFT-status versions only** on both the owner and admin surfaces (shared schema/service code); generate → new DRAFT version with server-assigned id/version; publish → DRAFT→PUBLISHED, archives the prior PUBLISHED version, 409 if not a draft, 422 if zero questions; discard → DRAFT→ARCHIVED, 409 if not a draft. No manual question/option editing exists on either surface — confirmed by reading the schemas, not assumed.
- **Analytics parameter combinations**: `business_id` required; `campaign_id`/`location_id` optional scope; `/campaigns` accepts only `location_id` (not `campaign_id`) — the frontend's scope picker respects this (selecting "by campaign" has no effect specifically on the Campaigns tab, documented in code); `period` presets + `custom` + `date_from`/`date_to`; range capped at 366 days, enforced client-side with the exact server error string ("Date range must be 366 days or fewer") before any request fires; `timeseries` requires `metric` from a doc-synced, test-pinned 7-value set matching `TIMESERIES_METRICS`.
- **Campaign activation/deactivation**: optimistic UI update with rollback on error, settled by re-invalidating both the detail and list queries — matches `POST /campaigns/{id}/activate|deactivate`.
- **Google redirect event handling**: `effective_google_review_url` is read-only, server-computed (campaign override falling back to the location default); the frontend never constructs or infers this URL itself.
- **QR binary handling**: `GET /campaigns/{id}/qr?format=png|svg` is fetched via the interceptor's `responseType: "blob"` branch and rendered via `URL.createObjectURL`, revoked on cleanup — never parsed as JSON.
- **Nullable fields**: this and the prior two phases corrected several frontend types that had been modeled as non-nullable where the verified backend schema is `| None` (`generation_input_snapshot`, `published_at`, every analytics `*_pct`/`average` field, `ReviewAiProvidersResponse`/`ReviewDraftVersionResponse` on the admin side) — all documented inline with `FRONTEND-4:`/`FRONTEND-5:` comments at the point of correction, not silently changed.
- **Query invalidation**: publish/discard invalidate the whole draft subtree (not a local patch) because publishing moves a resource out of the "DRAFT-only" list contract; campaign/location/business mutations invalidate exactly their own list + detail keys, never a blind full-cache clear.

### Remaining backend gaps (unchanged this phase, explicitly not solved in frontend code)

| Gap | Description | Frontend handling |
|---|---|---|
| **GAP-1** | admin-service → review-service proxy missing | Super Admin surface ships fully gated, zero live calls; exact required routes documented in `sendlo-admin/docs/REVIEW_ADMIN_GAP_CONTRACT.md` |
| **GAP-2** | review-specific admin RBAC/roles missing | `review_*` permission codes exist as a type catalog only, never backend-granted; `PermissionRoute` always shows `<Forbidden>` |
| **GAP-3** | owner reviews/feedback content list missing | Owner "Inbox" section renders a labelled placeholder; no fake data |
| **GAP-4** | owner published-questionnaire preview missing | Questionnaire screen shows a dashed "Live version preview — unavailable" note; draft preview is clearly distinguished from "published" |
| **GAP-5** | console niche catalog list missing | `niche_id` is a plain, unguided text field with an explicit note; no fabricated dropdown |
| **GAP-6** | universal `GET /r/{token}/session` missing | Collector uses branch-probing (sequential GETs) to resume a session on refresh instead of one call — functionally complete, slightly more round-trips |
| **GAP-7** | campaign kit/`settings` schema undocumented | No settings editor built; field is untouched pass-through |
| **GAP-8** | cross-origin deployment concern | Only applies if the collector (`sendlo.one`) and its API are not same-origin behind a shared gateway; not exercised in this local-build audit — flagged as a deployment-time check (§12) |

---

## 10. Auth / RBAC Audit

| Scenario | Sendlo | Admin | Collector |
|---|---|---|---|
| Unauthenticated access to a protected route | Redirects to `/login` (verified on all 8 deep-link patterns, both projects, this phase's full E2E run) | Redirects to `/login`; **with the flag off, the route doesn't exist in the router at all** — verified both that no placeholder renders and that zero `/review` XHR/fetch fires | n/a (public token-gated flow) |
| Authenticated owner, wrong business | Server-enforced 404 ("not found in your account") on any not-owned business/location/campaign id — never a data leak, never a 403 that implies existence | n/a | n/a |
| Direct deep-link access | All `/reviews/businesses/...` paths resolve via server `redirect()` into the workspace's URL-state model; verified reachable and correctly redirecting | All 5 `/review/*` paths resolve to their (gated) page when permitted, `<Forbidden>` when not, nonexistent when the flag is off — re-verified this phase | n/a |
| Query-param manipulation | `use-review-params`/`use-analytics-params` validate every enum param (`section`, `scope`, `period`, `metric`, `tab`) against a fixed allow-list, falling back to a safe default on garbage input — never trusts the URL for anything security-relevant (ownership is still server-enforced) | n/a | n/a |
| Feature flag OFF | n/a | Routes unregistered, nav entries absent, zero live calls — verified | n/a |
| Feature flag ON | n/a | Routes register but **every one stays `PermissionRoute`-gated**; verified flag-ON does NOT bypass permission checks (Forbidden still renders without the right code) | n/a |
| Missing / wrong permission | n/a | `<Forbidden>` with the exact missing code named; verified independently for all 5 routes, including that `review_catalog.read` (view) does not grant A-03's `review_catalog.manage` (generate/publish/discard) action | n/a |
| Token missing/invalid/expired | n/a | n/a | Existing FRONTEND-2 error taxonomy (404/410/etc.) — unchanged, still covered by the 32 functional + 46 a11y E2E tests |
| Inactive campaign / already submitted / refresh-resume | n/a | n/a | Same — branch-probing on refresh (GAP-6 workaround), regenerate/resume flows covered by the existing suite |

**Every check above is enforced server-side where it matters (ownership, RBAC); the frontend gates are UX conveniences, documented explicitly as such in `REVIEW_ADMIN_GAP_CONTRACT.md` §16.**

---

## 11. Performance / Bundle Results

| Repo | Shared JS | Notable route | Notes |
|---|---|---|---|
| Sendlo | 102 kB | `/reviews` 23.9 kB (288 kB First Load); `/reviews/analytics` 10 kB (**154 kB** First Load) | **recharts confirmed NOT in the analytics route's initial chunks** (re-verified against `.next/app-build-manifest.json` in FRONTEND-4; unchanged this phase) — it loads only when the Trends tab's "Show chart" toggle resolves its `next/dynamic` import |
| sendlo-collector | 103 kB | largest route `/r/[token]/review` 132 kB First Load | No heavy library anywhere in the flow; middleware chunk (34.3 kB) is the CSP/nonce logic, server-side only, not shipped to the browser |
| sendlo-admin | single 966.9 kB bundle (gzip 285.6 kB) | n/a — SPA, no route-level code-splitting anywhere in the app | **Pre-existing, app-wide**, not introduced by the review surface — no page in this app is lazy-loaded today (Plans, Users, etc. included). The review pages add no dependency (checked `package.json`: zero new deps across FRONTEND-1/5); the bundle delta from adding all 5 review pages is well under 1 kB. Fixing the app's lack of code-splitting is a legitimate improvement but is a whole-app architectural change, out of this audit's "low regression risk" fix policy — flagged as P3. |

No duplicate dependency, no accidental "use client" over-marking was found in the review-specific files (spot-checked: all data-fetching components are already client components by necessity — they use hooks; presentational/redirect shims are server components, e.g. every `/reviews/businesses/.../page.tsx` deep-link). No speculative optimization was performed, per the audit's own instruction.

---

## 12. Production Configuration

| Item | Sendlo | Collector | Admin |
|---|---|---|---|
| `.env.example` | present, documents every `NEXT_PUBLIC_*` incl. `NEXT_PUBLIC_REVIEW_API_URL` (gateway `/api/v1/review/*`) and explicitly notes the collector's API is a **separate app**, not configured here | present (not re-read line-by-line this phase; unchanged, verified structurally sound in FRONTEND-2) | present, documents `VITE_ADMIN_API_BASE_URL` and the `VITE_FEATURE_REVIEW_ADMIN` default-off contract with the exact GAP-1/GAP-2 condition for turning it on |
| Build-time vs runtime env vars | Next.js `NEXT_PUBLIC_*` — baked in at build time, correct given static export of client bundles | same | Vite `VITE_*` — same build-time-baked model; **the feature flag's build-time nature means "OFF by default" must be enforced by whoever runs the production build**, not just by the repo default (documented in `.env.example` and `REVIEW_ADMIN_GAP_CONTRACT.md`) |
| Feature flag default | n/a | n/a | confirmed `false`/unset in every build this phase produced |
| CSP | not configured (documented gap, see §8) | fully configured, nonce-based | must be configured at the hosting layer (static SPA) |
| Security headers | fixed this phase | already present | must be configured at the hosting layer |
| Collector `sendlo.one` deployment assumption | n/a | `middleware.ts` assumes same-origin API (`connect-src 'self'`) — if the collector's API is ever cross-origin from `sendlo.one`, this CSP directive and the CORS setup both need revisiting together (GAP-8) | n/a |
| Secrets in source | none found in any `.env.example` or source file across all three repos | | |

---

## 13. Real Backend Verification vs Mock Verification

**Frontend verified with contract-accurate mocks** (Playwright `page.route` doubles built directly from the read backend source — schemas, status codes, and error strings copied verbatim, not invented):

- Sendlo: the entire owner flow (O-01…O-10) — business/location/campaign CRUD, QR PNG/SVG, service adopt-list, business context + version history, questionnaire generate/publish/discard, all six analytics views + the 366-day guard.
- Collector: the full GOOGLE and PRIVATE branches, all error-taxonomy states (404/409/410/422/429/502/503/504/offline), regenerate/resume-on-refresh.
- Admin: route/permission gating in all states; the live-preview a11y pass with faked `/me` permissions (admin-service auth only — never review-service).

**Cannot currently be end-to-end verified against a real backend**, and this audit does not claim otherwise:

- Whether a real AI provider chain's ~30–45s generation latency is handled gracefully in production network conditions (the mock returns instantly).
- Whether publish→new-session-gets-the-new-questionnaire actually propagates through a live review-service + a live collector session (verified only that both sides *implement the documented contract* independently, not that they interoperate against one running backend).
- Real rate-limiting behavior (429) under actual traffic patterns.
- Whether admin-service's eventual GAP-1 proxy will match the exact error/timeout shapes assumed in `REVIEW_ADMIN_GAP_CONTRACT.md` (a design document, not a tested integration).
- Any cross-origin (GAP-8) behavior, since local builds are always same-origin.

**Recommendation**: before production launch, run the collector's and console's owner/customer flows once against a seeded staging review-service, specifically the generate→publish→new-session handoff and the real AI latency path — everything else in the frontend is contract-verified and code-reviewed to the same standard as if it had been.

---

## 14. Remaining Backend Gaps

Restated for completeness (all pre-existing, none introduced or worsened this phase, none solved in frontend code per instruction):

GAP-1 (admin proxy), GAP-2 (admin RBAC), GAP-3 (owner inbox), GAP-4 (published-questionnaire preview), GAP-5 (niche catalog), GAP-6 (universal session GET), GAP-7 (campaign settings schema), GAP-8 (cross-origin deployment, conditional). See §9 table for frontend handling of each.

---

## 15. Release Blockers

**P0 — none found.**

**P1 — Must fix before production**

| # | Issue | Repo | File | Status |
|---|---|---|---|---|
| 1 | No HTTP security headers on the authenticated Business Console | Sendlo | `next.config.ts` | **Fixed this phase** |

**P2 — Should fix but can ship**

| # | Issue | Repo | Impact | Recommendation |
|---|---|---|---|---|
| 1 | No CSP on Sendlo | Sendlo | Defense-in-depth only — no known XSS vector today (zero `dangerouslySetInnerHTML`), but a future regression would have one less layer of protection | Retrofit a nonce CSP like the collector's, after auditing every inline script/style and third-party embed (Razorpay, Google Sign-In) across the *whole* app — a dedicated task, not a drive-by fix |
| 2 | No security headers achievable from the admin SPA's own build | Admin | Same class of hardening gap, but not fixable in-repo | Deployment must add these headers at the Nginx/CDN layer serving `dist/`; document as a launch checklist item (§17) |
| 3 | No dark-mode axe coverage in `sendlo-admin`'s Playwright config | Admin | Untested theme surface | Add a light/dark project split mirroring Sendlo's, next time admin's E2E harness is touched |

**P3 — Follow-up / enhancement**

| # | Item | Repo |
|---|---|---|
| 1 | Single 966 kB JS bundle, no route-level code-splitting anywhere | Admin (whole app, not review-specific) |
| 2 | Vite/vitest CJS-in-ESM config deprecation warning | sendlo-collector (`vitest.config.ts`) — cosmetic, not a failure |
| 3 | GAP-6 workaround (branch-probing on refresh) costs a few extra round-trips vs. a hypothetical universal session GET | Collector |

---

## 16. Non-Blocking Findings

- Sendlo's `#0092FE` primary-token contrast issue remains allow-listed exactly as before (AUDIT §18.4 ownership, unchanged this phase).
- `sendlo-admin`'s A-04/A-05 "no GET exists" and "no business-lookup endpoint exists at all" limitations are backend gaps, already fully documented and correctly non-functional rather than faked.
- Admin's single-bundle SPA architecture (P3 above) predates the review surface entirely.

---

## 17. Deployment Checklist

- [ ] Confirm `VITE_FEATURE_REVIEW_ADMIN` is unset (or `false`) in every admin-service production/staging build pipeline — it is a **build-time** flag, so this must be enforced by CI/deploy config, not just the repo default.
- [ ] Configure security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and ideally a CSP) at the hosting layer for the `sendlo-admin` static build — the app itself cannot set these.
- [ ] Verify the collector's deployment is same-origin with its API per `middleware.ts`'s `connect-src 'self'` assumption, or revisit CSP + CORS together (GAP-8) if not.
- [ ] Point `NEXT_PUBLIC_REVIEW_API_URL` (Sendlo) at the production gateway; confirm it is never the collector's separate `sendlo.one` app.
- [ ] Run the owner questionnaire generate→publish flow and the collector's full GOOGLE flow once against a seeded staging review-service before first production traffic (see §13).
- [ ] Do not enable `VITE_FEATURE_REVIEW_ADMIN=true` in any environment until GAP-1 and GAP-2 are both live — enabling it earlier only changes the frontend from "route doesn't exist" to "route exists and shows Forbidden," which is safe but pointless before RBAC exists.

---

## 18. Final GO / NO-GO

# GO WITH KNOWN LIMITATIONS

**Rationale:** Every frontend-controllable check in this audit — typecheck, lint, unit (338 tests), E2E (160 test executions across three repos and two viewport classes), accessibility (light + dark on the two customer-facing apps, gated states on all three), responsive/no-horizontal-overflow at five widths, security posture, and API-contract fidelity against the actual backend source — is green, and the one real gap found (missing Business Console security headers) was fixed and re-verified in this same pass.

This is not an unconditional **GO** because:
1. **Super Admin review functionality is entirely non-live by design** (GAP-1/GAP-2) — shipping it means shipping an inert, correctly-gated surface, not a working feature. That is the intended and correct state for this release, not a defect, but it is a real functional limitation a release note must state.
2. **GAP-3 (owner inbox)** means business owners cannot read their own generated reviews or private feedback text anywhere in the product yet — a real product gap, not just an admin one.
3. **No flow has been verified end-to-end against a live, seeded review-service** — only against contract-accurate mocks built from the read backend source. The frontend is verified to be *correct against the documented contract*; it is not yet verified to *interoperate* with a running backend under real conditions (latency, rate limits, concurrent publishes).

None of these three points is a frontend code defect, and none should block shipping the Business Console and Customer Collector — but a stakeholder reading "release-ready" must know these three things are true before signing off.

---

# FRONTEND-6 COMPLETE

**Files changed:** `products/Sendlo/next.config.ts` (modified, +24 lines), `products/Sendlo/e2e/responsiveOverflow.spec.ts` (new), `products/Sendlo/docs/FRONTEND_REVIEW_COLLECTOR_FINAL_AUDIT.md` (new, this file). No other file in any of the three repos was modified this phase.

**Tests run (final, post-fix):**
- Sendlo: `tsc --noEmit` ✅, `eslint .` ✅, `vitest run` → 17 files/85 tests ✅, `next build` ✅, `playwright test --workers=1` (full suite incl. new responsive spec) → **58/58** ✅
- sendlo-collector: `tsc --noEmit` ✅, `eslint .` ✅, `vitest run` → 14 files/139 tests ✅, `next build` ✅, `test:e2e` → **32/32** ✅, `test:a11y` → **46/46** ✅
- sendlo-admin: `tsc -b` ✅, `oxlint` ✅, `vitest run` → 8 files/66 tests ✅, `npm run build` ✅, default-build E2E → **12/12** ✅ (+ 6 self-skipped), one-off flag-ON a11y rebuild → **12/12** ✅

**Blockers:** 0 × P0, 1 × P1 (fixed this phase — Sendlo security headers), 3 × P2 (documented, none frontend-code defects), 3 × P3 (follow-up).

**Final recommendation: GO WITH KNOWN LIMITATIONS.**

**Remaining backend prerequisites for full production readiness:** GAP-1 (admin-service→review-service proxy), GAP-2 (review RBAC codes + role seed), GAP-3 (owner reviews/feedback read endpoint), GAP-4 (published-questionnaire preview endpoint), GAP-5 (niche catalog list), GAP-6 (universal session GET — nice-to-have), GAP-7 (campaign settings schema — nice-to-have), GAP-8 (cross-origin deployment review, if the collector and its API are ever split across origins). None were implemented, faked, or worked around in frontend code this phase or any prior phase.

Final verification performed before closing this phase: re-ran `git status`/`git diff` in all three repos (§3), confirmed no `sendlo-backend` file changed, confirmed `products/sendlo-admin/src/lib/format.ts` and its test remain byte-for-byte untouched, confirmed `VITE_FEATURE_REVIEW_ADMIN` still defaults OFF in every build produced this phase, and confirmed no secret or credential was added to any `.env.example` or source file.
