# Sendlo Frontend — Implementation Report

> Generated after a full-session build-out against every doc in `docs/` (`frontend-handbook/`,
> `frontend-integration/`, and the standalone root docs). This is a status report, not a plan — every
> item under "Features Implemented" and "Features Already Complete" below is live in `src/` today,
> typechecked and linted clean, and (where noted) verified against the real `www.predo.one` backend with
> a live authenticated session, not just read from docs.
>
> **Source-of-truth conflicts found this pass**: none new. The one significant backend-vs-docs gap
> discovered earlier this session (`GET /media/{id}` expects `CreatorMedia`'s internal `id`, not the
> `platform_media_id` that `Automation.instagram_media_id` actually stores — confirmed live, calling it
> with the wrong id 422s) is documented inline in `src/hooks/instagram/useMediaDetail.ts` and worked
> around correctly (resolve by searching the account's media list instead of guessing which id to send).

---

## Features Implemented (this pass)

Everything below was a real, confirmed gap — not theoretical — found by re-reading the docs against the
actual rendered app (in one case, live in the browser with a real account).

| Feature | Files | Verification |
|---|---|---|
| Client-side REGEX pre-validation on automation keywords | `constants/matchTypes.ts` (new `isValidRegexPattern`), `wizard/step-keyword.tsx`, `automation-wizard.tsx`, `automations/[id]/page.tsx` | Blocks wizard progression / disables Save on an invalid pattern; typecheck+lint clean |
| `X-Request-ID` surfaced for support correlation | `components/shared/query-error-state.tsx` | Shown only for opaque 500/network errors, not typed/capability errors (per handbook §19) |
| Media-scope / workflow-status indicators on the Automations **list** (table + grid) | `automations-table.tsx`, `automation-card.tsx` | Were previously only on the detail page — confirmed live via screenshot against a real `SPECIFIC_MEDIA` automation |
| "Scoped post" resolution on automation detail | `hooks/instagram/useMediaDetail.ts` (new `useMediaByPlatformId`), `automations/[id]/page.tsx` | Live-verified: real thumbnail/caption/permalink now render, resolved via the media-list workaround above |
| Placeholder-service compliance comments | `services/{dashboard,contacts,notifications,integrations}.service.ts` | Each now states plainly which backend gap blocks it and why the mock branch stays, per handbook §18 citation |

A Rules-of-Hooks bug was introduced and caught **within this same pass** while building the scoped-post
card (a hook called after an early `return`) — fixed before it ever reached a build; noted here for
transparency, not left as a silent "gotcha."

---

## Features Already Complete (prior passes this session, still verified accurate)

- **Auth** — OTP-first dual-identifier registration (all steps), login, Google Sign-In (authorization-code
  flow, correct client type), forgot/reset/change password, change email/phone, sessions + revoke-all,
  login history, single-flight refresh mutex with proactive (JWT-`exp`-driven) renewal, logout.
- **Instagram** — connect (backend-owned `authorization_url`, no client-side URL construction), the
  always-200 callback branching (success/denied/missing-params/invalid-state/personal-account), status
  polling, accounts list/disconnect/refresh-profile, Media Library (the one real paginated list in the
  product), and the backend-redirect-based OAuth completion flow (built after discovering Meta redirects
  straight to `instagram-service`, not the frontend — a fix that required a backend contract too, provided
  and documented separately).
- **Automation CRUD** — create/list/detail/update/delete, optimistic `enabled` toggle with rollback,
  universal 409 refetch-and-reapply, capability-gate 403 handling on all five endpoints.
- **Message Templates** — full CRUD, 5-token variable allowlist mirrored client-side, 409
  refetch-and-reapply, not capability-gated (matches backend).
- **Workflow Engine** — media-scoping (`instagram_media_id`/`media_scope`, "Create automation" from a
  media card), and the full builder: all 4 step types with their real config shapes (`SEND_DM` with up to
  3 buttons, `PUBLIC_REPLY`, `HIDE_COMMENT`, `WAIT_FOR_MESSAGE`), debounced live analyze with inline
  per-step errors and dismissible warnings, versioned publish with a replace-confirmation dialog, and the
  dry-run Test panel.
- **Payment Service 2.0** — full plan catalog (`display.cta`-driven rendering, never branching on
  `slug`/`id === null`), both checkout paths sharing one in-app Checkout.js widget (`order_id` /
  `subscription_id` modes), verify → poll-session (never trusting the widget callback), billing status,
  current-plan, manual-renew, change-plan (both `next_cycle` and `immediate`), payment retry, invoice
  history.
- **Navigation** simplified (removed a fully-redundant "Keywords" page, moved Help into the user menu),
  UI polish pass (Instagram account card decluttered from 4 actions to 1 + a menu), dashboard duplicate
  empty-state fixed, Analytics' infinite-skeleton-on-error bug fixed.
- **Backend URL correctness** — confirmed `www.predo.one` (not the apex, which 301s and would silently
  downgrade every POST/PATCH/DELETE to GET).

---

## Features Still Pending

None that have real backend support. Every documented endpoint across all 4 services (auth, instagram,
automation — including message-templates and the workflow engine — and payment) is integrated; this was
verified by extracting every endpoint heading from the authoritative API guide and grep-matching each one
against `src/services/`.

The one item worth flagging as **backend-side, not frontend**: `GET /plans` on the live `www.predo.one`
deployment currently returns only the two synthesized `Free`/`Enterprise` entries — no real seeded plan
rows. Confirmed via a live authenticated capture. The fix is running `payment-service`'s
`seed_plans.py` against that deployment; no frontend change is possible or needed here.

---

## Backend Features Without Frontend

None found. This is the inverse check (does the backend expose anything the frontend never calls) — the
same endpoint-by-endpoint sweep above covers it in both directions.

---

## Frontend Features Waiting For Backend

Every one of these is an intentional, explicitly-labeled placeholder — pages/nav slots kept per this
project's own "never delete, disable and comment" convention, each citing the exact handbook section that
confirms no backend support exists:

| Feature | Where | Backend gap cited |
|---|---|---|
| Dashboard summary stats / performance chart / recent activity | `dashboard/page.tsx` (commented out) | §18.3, §18.9 — no analytics/activity-log endpoint |
| Contacts | `services/contacts.service.ts`, not in nav | §18.9 — `message_deliveries` has zero API exposure |
| Notifications feed | `services/notifications.service.ts`, bell removed from topbar | §18.4 — `AuthSecurityEvent` has zero consumers |
| Integrations / Campaigns / Posts | `services/integrations.service.ts`, `config/nav.ts` (commented) | §18.11 and no such entities exist at all |
| Workflow execution history / delivery log | Not built | `WORKFLOW_ENGINE_INTEGRATION.md` §11 — tables exist, zero API exposure |
| Conditional/branching workflow steps | `WorkflowStepInput.condition` typed but unused | §11 — reserved field, not interpreted by the engine |
| Workflow step retry-on-failure | Not built | §11 — explicitly no retry policy exists server-side |
| Message-template selection inside a workflow step | Not built | §11 — no such wiring exists; step config still takes raw text |
| File/media upload (avatar, video) | Not built | Confirmed no MinIO/S3, no multipart endpoint, anywhere |
| Chat / DM inbox reading | Not built | Sendlo only ever sends; no read/thread model exists |
| Search / server pagination (except Media Library) | Not built | No search endpoint; every other list is a full unpaginated array |

---

## Mock Data Removed

Replaced with real backend calls over the course of this session: auth (all of it), Instagram accounts/
status/media, automation CRUD, message templates (previously a fabricated "DM Templates" concept with
categories that don't exist backend-side), and billing in full (previously believed non-existent, then
built against a since-superseded single-checkout-path model, then rebuilt against Payment Service 2.0).

**Still mocked, correctly** (see table above): dashboard stats/activity, contacts, notifications,
integrations. Each now carries an explicit "backend not implemented yet" header comment as of this pass.

---

## APIs Connected

61 endpoints across auth-service, instagram-service, automation-service (including message-templates and
the workflow engine), and payment-service — see the compatibility-audit artifact published earlier this
session for the full endpoint-by-endpoint table, request/response shapes, and the live CORS/OAuth
verification evidence. Nothing has changed on the backend-compatibility side since that audit except the
additions in this report.

---

## Remaining TODOs

- Run `payment-service/app/scripts/seed_plans.py` against `www.predo.one` (backend-owned).
- Set `NEXT_PUBLIC_RAZORPAY_KEY_ID` and a production-correct `NEXT_PUBLIC_GOOGLE_REDIRECT_URI` before any
  non-local deploy (both still flagged from the compatibility audit; unchanged).
- A full `next build` has not been re-run since this pass's edits — typecheck and lint are clean, and
  every touched route has been live-verified through the running dev server, but a clean production build
  should still be run once the dev server isn't holding `.next` (see that incident earlier this session).

## Suggested Improvements

- Add basic security headers (CSP, `X-Frame-Options`, `Referrer-Policy`) in `next.config.ts` — flagged
  Low in the compatibility audit, still open.
- Consider a lightweight `middleware.ts` redirect for protected routes to match the backend handbook's
  Next.js guidance, rather than relying entirely on the client-side `ProtectedRoute` guard.
- `GET /plans/current` (limits/features for "X of Y used") is integrated as a hook (`useCurrentPlan`) but
  not yet surfaced in any screen — worth wiring into the billing subscription page once there's a real
  usage-count source to pair it with (payment-service tracks caps only, not usage, per its own docs).
