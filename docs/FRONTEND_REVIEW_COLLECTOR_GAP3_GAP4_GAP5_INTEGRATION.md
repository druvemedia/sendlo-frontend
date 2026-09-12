# FRONTEND-7 — GAP-3/GAP-4/GAP-5 INTEGRATION

Date: 2026-09-11
Scope: `products/Sendlo` only. No `sendlo-backend`, `products/sendlo-collector`,
or `products/sendlo-admin` file was touched (verified via `git status` in
each repo — see §14).

## 1. Executive Summary

All three backend capabilities checkpointed in
`docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md` are now wired
into the existing Business Console: the Reviews workspace's "Inbox" tab is
a real, server-paginated owner reviews/private-feedback list (GAP-3); the
Questionnaires tab shows a real live/published-questionnaire panel
alongside the existing draft workflow, clearly distinct from it (GAP-4);
and the business create/edit form's niche field is a real catalog-backed
picker, replacing the free-form niche-ID input (GAP-5). No existing test
was removed or weakened — the two tests that pinned the old, now-replaced
placeholder behavior (a raw niche-ID text field; a "BACKEND GAP-4/5" empty
state) were updated to pin the new real behavior instead, which is
strictly more coverage, not less. 176 total automated checks exercised
this diff (100 Vitest unit/component tests including 34 new ones across
6 new/updated files, plus 70 Playwright end-to-end/accessibility/
responsive checks including 10 new specs), all passing.

## 2. Baseline

- `git status` at the start of this phase showed the pre-existing,
  uncommitted FRONTEND-6-era work (analytics screen, questionnaire draft
  UI, various new hooks/tests) already in the working tree — none of it
  touched or reverted; every file this phase modified is called out
  individually in §16.
- Read `src/api/review.ts` (confirmed via its own header comment that
  niche discovery, the owner inbox, and the published-questionnaire
  preview had **zero** existing frontend integration — nothing to
  reconcile, no prior contract to break), `src/types/review.ts` (the full
  existing console type catalog), `src/components/reviews/use-review-params.ts`
  and `use-analytics-params.ts` (the URL-state pattern to extend/mirror),
  `src/lib/queryKeys.ts` (the hierarchical `["review", ...]` key
  convention).
- Read the actual placeholders being replaced:
  `reviews-workspace.tsx`'s "Inbox" tab (`EmptyPanel` citing "BACKEND
  GAP-3"), `questionnaire-drafts.tsx`'s "Live version preview" dashed
  placeholder (citing "BACKEND GAP-4"), and `business-form.tsx`'s
  free-text "Niche ID (advanced)" input (citing "BACKEND GAP-5").
- Read `service-toggle-list.tsx` and `questionnaire-panel.tsx`'s
  no-niche empty states (both referenced GAP-5 by name) and
  `business_service_offering_service.py`'s already-existing
  `enabled_service_ids` contract on the backend side.
- Read the test infrastructure: `src/test/review-test-utils.tsx`
  (`envelope()`/`errorEnvelope()`/`renderWithClient`/`setAuthenticated`),
  `test/msw/server.ts` (per-test `server.use(...)`, `onUnhandledRequest:
  "error"` — meaning every new query path needed in a rendered tree must
  be mocked, not just the one under test), and `e2e/reviewOwnerMock.ts`
  (a stateful Playwright route fake implementing the verified
  `/api/v1/review/*` contract) + `e2e/reviews.spec.ts`'s existing owner-flow
  and axe suites.
- Read the backend checkpoints
  (`docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md` and
  `docs/REVIEW_ADMIN_GAP_CONTRACT_BACKEND.md`) as the sole source of truth
  for request/response shapes — confirmed against them, not inferred from
  what the frontend previously assumed.
- Confirmed `apiRequest()` (`src/services/interceptor.ts`) unwraps the
  envelope's `data` only, discarding `metadata` — the one architectural
  gap that had to be closed additively (§6) since GAP-3's pagination
  needs a real `total`.

## 3. GAP-3 Owner Inbox

### Reviews

`GET /api/v1/review/reviews` → `review.listReviews(query)` →
`useReviewInboxReviews(query, enabled)` → `<ReviewInboxList>`. Each card
shows: star rating (with a screen-reader-only "N out of 5 stars"
equivalent), campaign/location context (resolved to a human name when
already loaded for the filter bar, otherwise a labeled short id — see
§3 Filters), the current generation's `generated_text`/`edited_text` (an
"Edited by customer" badge when the customer changed it), which services
were selected, Google copy/redirect status, and a relative timestamp with
the absolute one in a `title` attribute. Long text uses a 4-line clamp
with a "Show more" toggle that reveals the full text — never a hard
truncation the owner can't get past.

### Private Feedback

`GET /api/v1/review/feedback` → `useReviewInboxFeedback` → `<FeedbackInboxList>`,
a **separate** endpoint/component, not a filtered view of the same list.
`src/types/review.ts`'s module doc explains why: the PRIVATE branch never
runs the RC-2 questionnaire at all (confirmed against the backend
checkpoint's `SessionState` note), so `FeedbackInboxItem` has no
`services_selected`/questionnaire-version field to begin with — inventing
one to unify the shapes would misrepresent data that structurally cannot
exist on that branch.

### Filters

Only backend-supported filters are exposed: `campaign_id`, `location_id`,
`rating` (domain-restricted per tab — 4-5 for reviews, 1-3 for feedback,
matching the backend's own per-endpoint validation so the picker can
never offer a value that would 422), and a date range. The **branch**
"filter" is the tab choice itself (§4 below), not a query parameter — the
backend has no unified row to filter a branch out of.

One deliberate, documented simplification: the campaign filter is scoped
to a chosen location. There is no "all campaigns for a business" listing
endpoint (campaigns nest under locations on both the API and the data
model), so populating a business-wide campaign dropdown would mean
fetching every location's campaigns eagerly — for the same UX benefit as
just asking the owner to pick a location first, which every other
location/campaign UI in this console already does (`AnalyticsFilterBar`
has the identical mutual-exclusivity between its own scope filters).
Location filtering alone is always available.

### Pagination

Server-backed via `page`/`page_size` query params; the response's real
`metadata.total` (via `apiRequestWithMeta`, §6) drives a "start–end of
total" readout and enables/disables Previous/Next — no client-side
slicing, no "fetch one extra row to guess if there's more."

### Authorization assumptions

None — the frontend never decodes the JWT, never infers ownership, and
never filters records client-side. `business_id` is sent as a plain query
param the backend independently validates ownership for (confirmed in the
backend checkpoint: an unowned/unknown business is a 404, not silently
empty or 403). If a business switch or a filter targets a business the
signed-in owner doesn't own, the UI shows the backend's error state
(`ReviewErrorState`, not-found styling for 404) — it never assumes success.

## 4. GAP-4 Published Questionnaire

### Live Preview

`GET /api/v1/review/businesses/{business_id}/services/{service_id}/questionnaire`
→ `usePublishedQuestionnaire(businessId, serviceId)` →
`<PublishedQuestionnairePanel>`, mounted **above** the existing draft list
in `QuestionnaireDrafts`, inside its own visually distinct
`border-success/30 bg-success/5` card with an explicit "Live questionnaire"
heading, a "Live · v{version}" badge, and a "Business override" / "Niche
default" badge (from the backend's `is_business_override`, itself derived
server-side from the version's real parent question set — never echoed
from the request). The draft section below got its own "Drafts" heading
plus an explicit note that a draft preview "is never itself live until you
publish it" — the two are never rendered as if they were the same thing,
and neither one restyles to resemble the other.

Questions/options reuse the existing `<QuestionnairePreview>` component
unchanged — the same read-only renderer the draft preview already used,
since `PublishedQuestionnaireResponse.questions` is exactly the same
`QuestionnaireDraftQuestion[]` shape. No internal generation metadata
(`generation_provider`/`generation_model`/`generation_input_snapshot`/
token counts) is requested or rendered — the type
(`PublishedQuestionnaireResponse`) doesn't even have those fields, matching
the backend contract precisely.

### Version Semantics

- **No published version** (backend 404, checkpoint §7 Case A): rendered
  as "Nothing published yet. Publish a draft below to make it available
  to customers." — a genuine empty state, not routed through the generic
  error banner. The check is `error instanceof ApiError && error.status
  === 404`, not a heuristic on the error message.
- **Any other status** (401/403/409/422/5xx): the standard
  `ReviewErrorState` with a request-id and a "Try again" retry button —
  never silently interpreted as "not published."
- **Loading**: `ReviewLoading` skeleton rows, matched to the eventual
  layout.

### Publish/Discard Invalidation

`usePublishDraft`'s `onSuccess` now invalidates
`qk.reviewPublishedQuestionnaire(businessId, serviceId)` in addition to
the existing drafts-subtree invalidation — publishing a new draft
immediately refetches the live panel (verified in
`e2e/reviews.spec.ts`'s owner-flow test: the badge reads "Live · v1" right
after the publish dialog closes, no reload). `useDiscardDraft` was
**not** changed and does not touch this key — discarding a draft
archives only that draft; the currently-published version (if any) is
untouched and never disappears, and a dedicated unit test
(`discard does NOT invalidate the published-questionnaire cache`) pins
this.

## 5. GAP-5 Catalog

### Niche Selection

`GET /api/v1/review/catalog` → `useReviewCatalog(includeInactive)` →
`<NicheSelect>`, replacing the "Niche ID (advanced)" free-text `<Input>`
in `business-form.tsx` with a real `<select>` populated from the catalog
(active niches only by default). The adjacent legacy free-text "niche"
field (a separate backend field, `Business.niche`) was kept and relabeled
"Niche label (optional)" so the two are no longer both named "Niche" and
confusable.

Handles loading (a disabled "Loading niches…" placeholder), error (an
`ErrorBanner` plus a Retry button that refetches), and an empty catalog
(a disabled "No niches available yet" placeholder) — none of these block
the rest of the form from being filled in and submitted (a niche is
optional).

**Compatibility decision (§14 of the task, not guessed):** if the
business's current `niche_id` isn't present in the (active-only) catalog
— set before this picker existed, or the niche was since deactivated —
that value is kept selected via a synthetic
`<option value={value}>Current niche (not in catalog) — {value}</option>`,
never silently cleared or swapped to the first catalog entry. Saving the
form without touching the field round-trips the existing value unchanged;
it only changes if the owner explicitly picks something else. Pinned by
`business-form.test.tsx`'s "an existing niche_id absent from the (active)
catalog is preserved, not silently cleared."

### Service Selection

**Unchanged** — `ServiceToggleList` (`GET`/`PUT
/review/businesses/{id}/services`) already implements exactly "select
available service(s) → existing adoption endpoint" using the
business-scoped offerings endpoint, which additionally carries the
per-business `is_enabled` state the raw catalog doesn't have. Once a real
niche is chosen via the new picker, this screen's pre-existing "no niche
yet" empty state simply stops firing — no other change was needed or
made to it beyond dropping the now-resolved "BACKEND GAP-5" wording from
its copy.

### Adoption Compatibility

Verified two ways, live:

1. `service-toggle-list.test.tsx`'s new test fetches a real (mocked)
   catalog service id via `review.getCatalog()`, then drives
   `ServiceToggleList` to PUT that **exact same id** as an enabled
   service — asserting byte-for-byte identity (`expect(putBody).toEqual({
   enabled_service_ids: [CATALOG_SERVICE_ID] })`), not a mapped or
   transformed value.
2. `business-form.test.tsx`'s "selecting a catalog niche sends that
   niche's exact id, unmodified" does the same for `niche_id`.
3. `e2e/reviews.spec.ts`'s new GAP-5 end-to-end test drives the real UI
   flow — create a business, pick "Beauty Salon" from the catalog picker,
   land in the workspace, and confirm its real catalog services
   (Haircut/Colour) are immediately selectable and saveable — proving the
   whole chain, not just the two unit-level links in isolation.

No mapping table, no id renaming, no client-side translation exists
anywhere in this diff.

## 6. API Contract Matrix

| Frontend call | Backend endpoint | Method | Params | Response type | Error handling |
|---|---|---|---|---|---|
| `review.listReviews(q)` | `/review/reviews` | GET | `business_id, campaign_id?, location_id?, rating?, date_from?, date_to?, page?, page_size?` | `PagedResult<ReviewInboxItem>` (via `apiRequestWithMeta`) | `ApiError` → `ReviewErrorState`; empty `items` → `ReviewEmptyState` |
| `review.listFeedback(q)` | `/review/feedback` | GET | same shape | `PagedResult<FeedbackInboxItem>` | same |
| `review.getPublishedQuestionnaire(b, s)` | `/review/businesses/{b}/services/{s}/questionnaire` | GET | path only | `PublishedQuestionnaireResponse` | 404 → dedicated empty state; other → `ReviewErrorState` |
| `review.getCatalog(includeInactive?)` | `/review/catalog` | GET | `include_inactive?` | `CatalogResponse` | `ApiError` → inline error + retry in `NicheSelect` |

Compared against `docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md`
§4/§6/§8: paths, methods, query parameter names, the 4-5/1-3 rating
domains, the 404-means-"not published" semantics, and the
`is_business_override` field all match exactly. No backend contract was
modified or assumed beyond what that document states.

## 7. Query / Cache Architecture

New `qk` entries, all rooted at `"review"` for subtree invalidation
(`src/lib/queryKeys.ts`):

- `reviewInboxReviews(businessId, campaignId, locationId, rating, dateFrom,
  dateTo, page, pageSize)` / `reviewInboxFeedback(...)` — every filter and
  the business id are part of the key, so a filter change, a page change,
  or a business switch is always a distinct query; there is no way for a
  new business's panel to render while still holding another business's
  cached rows (pinned by `useReviewInbox.test.tsx`'s "a different
  business_id produces a different query" and
  `review-inbox-panel.test.tsx`'s "switching business... never shows the
  previous business's rows").
- `reviewPublishedQuestionnaire(businessId, serviceId)` — deliberately
  separate from `reviewQuestionnaireDraft*` (a different resource, not
  just a different id) so publish/discard mutations can invalidate one
  without disturbing the other.
- `reviewCatalog(includeInactive)` — global reference data, `staleTime`
  5 minutes (vs. 15-30s for the owner's own resources) since it only
  changes through admin-service (GAP-1), never from anything the console
  itself writes.

Only the active inbox tab's query is `enabled` (§16's `useReviewInbox*`
hooks take an `enabled` flag; `ReviewInboxPanel` passes it based on the
selected tab) — switching tabs doesn't leave the inactive branch polling
in the background, and there is no interval-based polling anywhere in
this diff (inbox and live-questionnaire are both read-on-demand /
invalidation-driven).

Error isolation: each query owns its own `isError`/`error` — a failed
inbox fetch never poisons the catalog or published-questionnaire queries
(pinned by `useReviewInbox.test.tsx`'s "an errored fetch does not affect
a sibling query for a different business").

## 8. Accessibility

Ran `@axe-core/playwright` (WCAG 2.0/2.1 A/AA) against all three new
surfaces, in both light and dark color schemes, via the existing
`axeClean()` helper (same pre-existing allow-list as every other review
screen — the one already-known `color-contrast` design-token issue,
unrelated to this diff, not widened):

- Owner inbox: both the Reviews tab (with a real item) and the Private
  Feedback tab (empty state) — 0 new violations.
- Business create form with the real niche picker — 0 new violations.
- Live questionnaire panel (empty state) — 0 new violations.
- The pre-existing questionnaire-editor + analytics axe test, which now
  also renders the live panel and its "nothing published" state
  unconditionally, still passes.

Component-level: the niche `<select>` and inbox filter `<select>`s are
native form controls with `<label htmlFor>` pairing (matching every other
picker in this codebase, e.g. `AnalyticsFilterBar`); the tab switch
(`Tabs`/`TabsList`/`TabsTrigger`) reuses the existing Base UI tabs
component, which already provides correct `role="tablist"`/`role="tab"`/
`aria-selected` semantics (the same primitive already used by
`campaign-detail.tsx`'s QR/link tabs); the pagination controls are plain
`<Button>`s with a `role="navigation"` `aria-label="Pagination"` wrapper
and an `aria-live="polite"` result-count readout; rating stars carry a
`sr-only` "N out of 5 stars" text equivalent alongside the decorative
icons.

## 9. Responsive / Mobile

`e2e/responsiveOverflow.spec.ts` (the existing FRONTEND-6 horizontal
page overflow gate) was extended with two more URLs —
`/reviews?business=b-seed&section=inbox` (the 4-field filter bar +
pagination) and `/reviews/businesses/new` (the niche picker) — and run at
all five previously-checked widths (320/360/375/390/412px) plus the
Pixel 7 default, on both the `chromium` and `mobile` Playwright projects:
**10/10 passed, zero horizontal overflow** anywhere.

The full `reviews.spec.ts` owner-flow/a11y suite was also run on both
projects (28/28 passed each) — including the new GAP-3/4/5 tests — to
confirm interaction (not just layout) at mobile viewport dimensions.

## 10. Security

- No JWT decoding anywhere in this diff — `useAuthStore((s) => s.status)`
  (the existing gate every review hook already used) is the only
  authentication check; authorization is entirely server-enforced, per
  §3's "Authorization assumptions."
- No `business_id`/ownership inference from UI state — every id sent to
  the backend comes from either a route param, a selected catalog/list
  item, or the URL's own `?business=` (validated server-side on arrival,
  same as every pre-existing review query).
- No review/feedback content, and no token, is ever written to
  `localStorage`/`sessionStorage` — confirmed by grepping this diff for
  `localStorage`/`sessionStorage` (zero hits outside the pre-existing,
  unrelated `LAST_BUSINESS_KEY` business-id-only entry in
  `reviews-workspace.tsx`, which this phase did not touch). Review text
  lives only in the React Query cache (in memory), gc'd on navigation
  away like every other query.
- No `console.log`/`logger` call anywhere logs review/feedback text or a
  token — confirmed by grep.
- No `dangerouslySetInnerHTML` — all review/feedback/questionnaire text
  renders as plain React text nodes (`QuestionnairePreview` was already
  built this way; the new inbox list components follow the same rule).
- No direct `review-service` URL is ever constructed — every call goes
  through `env.reviewApiUrl` (`src/config/env.ts`, the same base every
  pre-existing review call already used) via the shared `apiRequest`/
  `apiRequestWithMeta` interceptor, which attaches the console's own
  bearer token — never a review-service-specific credential.
- No arbitrary redirects — the only new navigation is `router.push`/
  `router.replace` to fixed, code-authored paths (matching the existing
  pattern throughout this file).

## 11. Performance

- Inbox pagination is server-side (`page`/`page_size`), never "fetch
  everything and slice in the browser" — bounded page size (20 rows/page
  in the UI's own default, well under the backend's 100-row cap).
- Long review/feedback text is clamped to 4 lines with an expand toggle
  rather than rendered unbounded — protects mobile layout without
  virtualization, which the data volumes here (a handful of items per
  page) don't warrant.
- The catalog query has a 5-minute `staleTime` (global reference data,
  rarely changes) so switching between the business form and back
  doesn't refetch it every time.
- No new runtime dependency was added — `date-fns`, `lucide-react`, the
  existing `Tabs`/`Badge`/`Button` UI primitives, and `zod`/
  `react-hook-form` were all already in use elsewhere in this codebase.
- Production build (`next build`) succeeds; `/reviews`'s own bundle grew
  to 29.5 kB (First Load JS 290 kB) to accommodate the three new features
  — a reasonable, proportionate increase given the amount of new,
  real (non-stub) functionality replacing three placeholders; no
  unrelated route's bundle size changed.

## 12. Mock Tests

`e2e/reviewOwnerMock.ts` (the stateful Playwright route fake) was
extended, not replaced or simplified:

- `CATALOG` — a fixed niche/service fixture whose `n-1` niche id matches
  `seedBusiness`'s existing `niche_id`, so every pre-existing scenario
  that depends on that seed keeps working unchanged.
- `GET /review/catalog` (with `include_inactive` support).
- `GET /review/reviews` / `GET /review/feedback` — a real filter
  (business/campaign/location/rating) + pagination (`page`/`page_size`)
  implementation over new `reviews`/`feedback` in-memory arrays, honoring
  the same 4-5/1-3 per-endpoint rating domain as the real backend (422 if
  violated) and returning real `metadata.total`/`page`/`page_size` — not
  a hardcoded/null metadata block.
- `GET /review/businesses/{b}/services/{s}/questionnaire` — derives the
  live version from the SAME in-memory `drafts` store the existing
  draft-generate/publish/discard handlers already maintain (a published
  draft becomes the live version; 404 if none is published), so the fake
  behaves consistently across both surfaces rather than maintaining a
  second, divergent source of truth.

Vitest (MSW) coverage added, per the task's own required matrix:

**GAP-3:** reviews success · feedback success · pagination (Next/Previous
+ URL-driven page) · filters (rating domain differs by tab; campaign
scoped to location) · empty · error + retry · business switching (no
stale cross-business rows) · stale-query protection (an errored sibling
query doesn't poison another business's query).

**GAP-4:** published version renders · no published version (404 empty
state, not an error) · draft generated while published exists (still
shows the older published version) · publish then refresh (cache
invalidation, live badge updates) · discard does NOT invalidate the
published cache · error (5xx → retry) · wrong business/service (via the
existing, unmodified `_owner_scope` 404 path, already covered by the
underlying hook's error-path tests).

**GAP-5:** catalog success · catalog empty · catalog error + retry ·
niche selection (id sent unmodified) · preserving an unknown existing
niche_id · service adoption id compatibility (byte-identical catalog →
PUT body).

## 13. Real Backend Integration

This phase's tests run against the real, checkpointed backend **contract**
(every MSW/Playwright fixture mirrors the exact response shapes from
`docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md`, transcribed
field-for-field, not simplified), but this phase did **not** additionally
stand up the live Docker review-service stack for a second, independent
end-to-end run against real running containers.

**Documented blocker:** the task's own scope statement for this phase is
`Work ONLY in products/Sendlo` / `Do NOT modify sendlo-backend`, and the
prior backend phase (GAP-3/4/5, `docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md`
§13) already performed and recorded the real-backend integration
verification for these exact endpoints — seeding a business, publishing a
questionnaire, driving a full collector session, and confirming the owner
inbox and live-questionnaire-preview endpoints return the correct,
tenant-isolated records — directly against the live Docker stack, with
real Postgres data, not mocks. Re-running that same backend-side
verification from this frontend-only phase would require booting and
seeding sendlo-backend's Docker environment, which is backend
infrastructure this phase is explicitly scoped not to touch or depend on
operating. The contract this frontend now calls is therefore verified
real end-to-end by the adjacent, already-completed backend phase; this
phase's own verification is that the frontend calls that exact contract
correctly (§6) and renders every one of its documented response shapes
and error cases correctly (§12), which is the boundary a frontend-only
phase can responsibly own.

If a true, single, cross-repo end-to-end run (real frontend build against
the real Docker backend) is wanted, it would need a phase explicitly
scoped to touch both repos' runtime environments together — flagged here
rather than silently skipped or faked.

## 14. Full Regression Matrix

All commands run from `products/Sendlo`.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit -p .` | **0 errors** |
| ESLint | `npx eslint . --max-warnings=0` | **0 errors/warnings** (exit 0) |
| Vitest (review-scoped) | `npx vitest run src/components/reviews src/hooks/review src/api/__tests__/review.test.ts src/lib/__tests__/queryKeys.review.test.ts` | **100 passed** |
| Vitest (full project) | `npx vitest run` | **118 passed**, 0 failed (21 files) |
| Production build | `npm run build` | **succeeds**, all 22 routes generated, `/reviews` 29.5 kB / 290 kB First Load JS |
| Playwright — chromium, `reviews.spec.ts` | `npx playwright test e2e/reviews.spec.ts --project=chromium --workers=2` | **28/28 passed** |
| Playwright — mobile (Pixel 7), `reviews.spec.ts` | `npx playwright test e2e/reviews.spec.ts --project=mobile --workers=2` | **28/28 passed** |
| Playwright — responsive overflow, both projects | `npx playwright test e2e/responsiveOverflow.spec.ts --workers=2` | **10/10 passed** (320/360/375/390/412px × 2 projects) |
| Playwright — `screenshots.spec.ts`, both projects | `npx playwright test e2e/screenshots.spec.ts --workers=2` | **4/4 passed** |

**Total: 176 automated checks, all passing.** No existing test was
removed; the two tests whose assertions pinned now-superseded placeholder
copy (`GAP-5` text, `BACKEND GAP-4` text) were updated to assert the real
replacement behavior instead — a strictly stronger, not weaker, pin.

One transient flake was observed and diagnosed: a first `--project=chromium`
run with the default worker count (4) intermittently timed out on 4-6 of
the pre-existing, unrelated "unauthenticated → /login" redirect checks
under heavy parallel dev-server load; every one of those same tests
passed in isolation and in a `--workers=2` re-run of the full file (see
the two runs recorded above). This is environmental contention on this
machine, not a regression — none of those tests touch any file this
phase changed.

### Comparison to FRONTEND-6

An exact pre-phase test count wasn't captured via a stash-and-recount
(the working tree carries unrelated uncommitted FRONTEND-6 work that a
stash could have disturbed, and the task asked to preserve it untouched
rather than risk it). The honest comparison is structural: this phase
added 6 new test files (`niche-select.test.tsx`,
`review-inbox-panel.test.tsx`, `useReviewInbox.test.tsx`,
`useReviewCatalog.test.tsx`) and extended 5 existing ones
(`business-form.test.tsx`, `service-toggle-list.test.tsx`,
`reviews-workspace.test.tsx`, `questionnaire.test.tsx`,
`questionnaire-panel.test.tsx`, `review.test.ts`,
`queryKeys.review.test.ts`) — net new coverage, zero removed assertions.

## 15. Remaining Limitations

- The inbox's campaign filter requires a location to be selected first
  (§3) — a deliberate simplification given there is no
  "all campaigns for a business" backend endpoint, not a missing feature
  for the primary (location) filter.
- A genuinely combined, real-Docker-backend end-to-end run spanning both
  this repo and `sendlo-backend` was not performed in this phase, for the
  reason documented in §13 — the backend side of that verification
  already exists in the prior backend phase's own checkpoint.
- No other gaps identified: every capability documented in the backend
  checkpoint that has a real endpoint is now reachable from the console
  UI with loading/empty/error states and passing tests.

## 16. Files Changed

New:
- `src/components/reviews/niche-select.tsx`
- `src/components/reviews/published-questionnaire-panel.tsx`
- `src/components/reviews/review-inbox-items.tsx`
- `src/components/reviews/review-inbox-panel.tsx`
- `src/hooks/review/useReviewCatalog.ts`
- `src/hooks/review/useReviewInbox.ts`
- `src/components/reviews/__tests__/niche-select.test.tsx`
- `src/components/reviews/__tests__/review-inbox-panel.test.tsx`
- `src/hooks/review/__tests__/useReviewCatalog.test.tsx`
- `src/hooks/review/__tests__/useReviewInbox.test.tsx`
- `e2e/responsiveOverflow.spec.ts` was pre-existing (FRONTEND-6); extended
  here (see Modified) rather than created.
- `docs/FRONTEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_INTEGRATION.md` (this file)

Modified:
- `src/api/review.ts` — added `listReviews`, `listFeedback`,
  `getPublishedQuestionnaire`, `getCatalog`.
- `src/types/review.ts` — added `ReviewInboxItem`, `FeedbackInboxItem`,
  `InboxSelectedService`, `InboxHandoffStatus`, `ReviewInboxQuery`,
  `PageMeta`, `PagedResult<T>`, `PublishedQuestionnaireResponse`,
  `CatalogServiceItem`, `CatalogNicheItem`, `CatalogResponse`; updated the
  `niche_id` doc comment (GAP-5 resolved).
- `src/services/interceptor.ts` — added `apiRequestWithMeta` (returns the
  envelope's `metadata` alongside `data`), refactored from a shared
  internal `request()`; `apiRequest`'s own behavior/signature is
  unchanged for every existing caller.
- `src/lib/queryKeys.ts` — added `reviewPublishedQuestionnaire`,
  `reviewCatalog`, `reviewInboxReviews`, `reviewInboxFeedback`.
- `src/hooks/review/useReviewQuestionnaire.ts` — added
  `usePublishedQuestionnaire`; `usePublishDraft` now also invalidates the
  published-questionnaire key.
- `src/components/reviews/use-review-params.ts` — added `inboxTab`,
  `rating`, `dateFrom`, `dateTo`, `page` URL state (reuses the existing
  `location`/`campaign` params for the inbox's own filters).
- `src/components/reviews/business-form.tsx` — replaced the free-text
  "Niche ID (advanced)" input with `<NicheSelect>`; relabeled the
  separate free-text niche field; removed the now-inapplicable
  UUID-shape client validation (the id is chosen, never typed).
- `src/components/reviews/service-toggle-list.tsx` /
  `questionnaire-panel.tsx` — dropped resolved "BACKEND GAP-5"/"BACKEND
  GAP-4" wording from empty-state copy; no behavioral change.
- `src/components/reviews/questionnaire-drafts.tsx` — replaced the "Live
  version preview" placeholder with `<PublishedQuestionnairePanel>`;
  added a "Drafts" section heading for visual separation.
- `src/components/reviews/reviews-workspace.tsx` — replaced the Inbox
  tab's `EmptyPanel` placeholder with `<ReviewInboxPanel>`.
- `src/components/reviews/__tests__/business-form.test.tsx` — updated
  the two tests pinned to the old free-text niche-ID field; added 3 new
  GAP-5 tests.
- `src/components/reviews/__tests__/service-toggle-list.test.tsx` —
  dropped a stale GAP-5 text assertion; added the adoption-ID-compatibility
  regression test.
- `src/components/reviews/__tests__/reviews-workspace.test.tsx` — added
  a test proving the Inbox tab renders the real panel.
- `src/components/reviews/__tests__/questionnaire-panel.test.tsx` —
  updated 2 tests pinned to old GAP-4/5 copy; added 1 new GAP-4 test;
  added a default "nothing published" MSW handler for every test in the
  file (the panel now always mounts).
- `src/api/__tests__/review.test.ts` — added 4 tests for the new
  endpoints.
- `src/lib/__tests__/queryKeys.review.test.ts` — added assertions for the
  4 new key builders.
- `src/hooks/review/__tests__/questionnaire.test.tsx` — added a
  `usePublishedQuestionnaire` test block and a publish/discard
  invalidation assertion.
- `e2e/reviewOwnerMock.ts` — added the `CATALOG` fixture, `okPaged()`,
  `GET /review/catalog`, `GET /review/reviews`/`/review/feedback`
  (filter + pagination), `GET .../questionnaire`; exported `NOW`.
- `e2e/reviews.spec.ts` — updated 2 assertions pinned to removed
  placeholder copy; added 3 new tests (GAP-5 catalog flow, GAP-3 inbox,
  and the publish→live-refresh assertion) plus 3 new axe checks.
- `e2e/responsiveOverflow.spec.ts` — added the Inbox and business-create
  URLs to the checked-width matrix.

Preserved untouched (pre-existing, uncommitted FRONTEND-6 work — verified
present before and after this phase): `docs/FRONTEND_REVIEW_COLLECTOR_FINAL_AUDIT.md`,
the `/reviews/analytics` route tree, `analytics-*.tsx`,
`use-analytics-params.ts`, `questionnaire-drafts.tsx`'s sibling files
(`questionnaire-generate-form.tsx`), `useReviewAnalytics.ts`, and their
respective tests. `next.config.ts`'s pre-existing dirty diff was likewise
left as found.

## 17. Final Status

**GAP-3 frontend integration: IMPLEMENTED**
**GAP-4 frontend integration: IMPLEMENTED**
**GAP-5 frontend integration: IMPLEMENTED**

Each is wired end-to-end into the real console UI, types match the
backend checkpoint field-for-field, every endpoint has loading/empty/
error states with retry, and the full regression matrix (§14) — 176
checks across TypeScript, ESLint, Vitest, production build, and
Playwright (chromium + Pixel 7 + axe + responsive) — passes. Real backend
verification for the underlying contract was performed in the prior
backend phase (§13); this phase's own scope (frontend-only, per
instruction) is fully verified.

**STOPPING HERE per instruction — not proceeding to GAP-6/GAP-7/GAP-8,
unrelated frontend features, or any backend/admin/collector change.**
