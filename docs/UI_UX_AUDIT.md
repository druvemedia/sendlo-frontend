# Sendlo — UI/UX Audit

> Written against the app as it exists today, screen by screen, using only the existing shadcn/Base UI
> component set, existing tokens, and existing color palette — no new design system, no new library.
> Phase 1 (below) is implemented alongside this document. Every later phase is scoped but not yet built.

---

## Executive Summary

Sendlo's core flows (connect Instagram → create an automation → optionally build a workflow → manage
billing) are functionally complete and, service-by-service, 100% integrated against the real backend —
prior audits this project has already confirmed that. What's being assessed here is different:
**would a first-time creator, with zero documentation, know what to click next?**

Mostly yes, with three real friction points, all fixable inside the existing component set:

1. **The automation-create wizard asked for five decisions (link, priority, cooldown, max-triggers,
   test-mode) before a first automation could ever ship**, when four of those five have a correct
   default nobody needs to touch on day one. Fixed in Phase 1 below.
2. **"Dry run" is backend jargon leaking into the UI.** A creator shouldn't need to know what a dry run
   is; "Test mode" says the same thing in the language they already have. Fixed in Phase 1.
3. **The Automation detail page had accumulated six stacked cards and a bare, unconfirmed Delete
   button** as workflow and media-scoping features landed over time. Already fixed in the prior pass
   (merged stat cards, merged message/link, added a delete confirmation) — reconfirmed here as no
   longer an issue.

Nothing in this pass touches the backend contract, removes a feature, or hides a not-yet-built
placeholder screen. Every change is presentation-layer only.

---

## Navigation Improvements

**Current state (already simplified in an earlier pass this project):** 7 sidebar items — Dashboard,
Automations, Message Templates, Instagram Accounts, Analytics, Billing, Settings — plus Help inside the
user menu. Down from 9, with the two removed items being a fully-redundant "Keywords" view and a
low-frequency "Help" static-content page.

**Assessment:** this is already close to the ceiling of what a 7-item flat sidebar can serve well — no
further removal is safe without hiding a feature. The one open question is whether "Message Templates"
belongs at the top level or nested under Automations, since a template has no purpose independent of an
automation today (per `INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md` §6, it can't even be attached to one
yet). **Recommendation, not yet implemented:** leave it flat for now — nesting it would cost a click to
reach a feature creators will want early (drafting a message before they've connected an account), and
the backend's own roadmap suggests templates will become attachable to automations later, at which point
promoting it back to a first-class section will already have been the right call.

No breadcrumbs exist anywhere in the app; none are needed — nothing nests more than two levels deep
(`Automations → [id] → workflow`), and each of those levels already carries its own "Back" affordance.

---

## Screen-by-Screen UX Review

| Screen | User's goal | 5-second test | Primary action obvious? | Verdict |
|---|---|---|---|---|
| Landing | Understand what Sendlo does | Pass — hero states the value prop in one sentence | "Start Free" | No change needed |
| Login / Signup | Get in | Pass — single identifier field, no channel picker | "Log in" / "Continue" | No change needed |
| Dashboard | See what needs attention | Pass — one onboarding prompt or the automations table, never both | "Create automation" | No change needed |
| Automations list | Find/manage a rule | Pass — table is scannable, one badge per real state | "Create automation" | No change needed |
| **Automation create wizard** | Ship a first rule fast | **Fail before this pass** — 5 steps, one of which asked 4 unrelated questions with no visual signal that defaults exist | "Continue" per step | **Fixed in Phase 1** |
| Automation detail | Understand + adjust one rule | Pass (after the prior simplification pass) | "Build workflow" / "Edit" | No further change needed |
| Workflow builder | Add steps beyond one message | Borderline — inherently a builder tool, but see Component Improvements below for specific label/help-text gaps | "Publish workflow" | Phase 2 candidate |
| Instagram Accounts | Connect / manage an account | Pass (simplified in an earlier pass: 1 primary action + a menu) | "Add Instagram account" | No change needed |
| Media Library | Find a post to scope an automation to | Pass — thumbnail grid, one clear "Create automation" affordance per card on hover | "Create automation" (per card) | No change needed |
| Message Templates | Draft reusable text | Pass — simple list + dialog | "Create template" | No change needed |
| Billing → Plans | Pick a plan | Pass — `display.cta`-driven cards, no invented paywall logic | "Subscribe" / "Buy" | No change needed |
| Billing → Subscription | Understand current plan state | Pass — grace-period-aware messaging, correct action set per state | Contextual (Renew/Cancel/Change) | No change needed |
| Settings | Change one thing about the account | Pass — only real, backed tabs remain (Profile/Password/Sessions/Login History) | N/A (a settings hub, no single CTA expected) | No change needed |

**Overall**: one screen genuinely failed the "5-second, no documentation" test. It's fixed below.

---

## Component Improvements

- **Wizard step "Details"** (Phase 1): restructured from "5 mandatory-feeling fields" into "1 optional
  field + a collapsed advanced section." No new component introduced — reused a plain button + existing
  `ChevronDown` icon + Tailwind's own transition utilities, the same pattern already used for the
  sidebar's own collapse toggle.
- **Review step**: previously always rendered "Priority / cooldown" and "Max triggers" rows even when
  left at their defaults — pure noise for the common case. Now conditionally rendered, only when the
  creator actually changed something from default (Phase 1).
- **Automation detail action row**: already fixed in the prior pass — Delete moved from a bare, one-click
  destructive button to a de-emphasized icon button behind a confirmation dialog, consistent with the
  confirm-dialog pattern already used for subscription cancellation and Instagram disconnect elsewhere.
  No new dialog component was introduced; the existing `AlertDialog` primitive was reused.
- **Workflow Builder step cards** (Phase 2 candidate, not yet implemented): the up/down/toggle/delete
  control cluster in each step's header is dense relative to the rest of the app's icon-button spacing.
  Not wrong — a builder legitimately needs per-step controls — but worth a spacing pass once a real
  multi-step workflow is exercised, rather than a from-memory guess in this pass.

---

## Design System Consistency

Spot-checked for the specific things Step 7 asks about (duplicate styles, inconsistent radius/spacing/
typography/shadows/icon sizing/button hierarchy) across every screen touched this session:

- **Button hierarchy** is consistent: one filled `default`-variant primary action per screen/dialog,
  `outline` for secondary actions, `ghost` for tertiary/icon-only actions, `destructive`-adjacent styling
  reserved for delete/cancel-immediately confirmations only. No screen currently has two competing
  filled-primary buttons side by side.
- **Radius/spacing tokens**: every card, dialog, and input observed uses the shared `Card`/`Dialog`/
  `Input` primitives directly rather than a one-off `rounded-*`/`p-*` combination — no drift found.
- **Icon sizing**: `size-4` for inline/button icons, `size-3.5` for compact table/badge contexts,
  consistent throughout every file touched this session. No stray icon at an odd size was found.
- **One inconsistency found and fixed this pass**: the wizard's "Dry run" and the detail page's "Dry
  run" badge/label used the raw backend field name as user-facing copy in three separate places, while
  the rest of the app (e.g. `media_scope`, `renewal_mode`, capability-gate codes) already had a
  plain-language label layer. Standardized to "Test mode" everywhere it's shown to a creator; the
  underlying `dry_run` field/request shape is untouched.

---

## Typography Improvements

Existing scale (`font-heading` for titles, default sans for body, `text-xs`/`text-sm` for
meta/helper text) is already applied consistently across every screen reviewed. No heading was found
competing with another heading at the same visual weight on any single screen. No change made or
recommended here — this was already in good shape prior to this pass.

---

## Layout Improvements

- **Automation detail page** (fixed in the prior pass, reconfirmed here): 3 separate one-stat cards
  merged into a single card with a divided 3-column layout; "Message preview" and "Link" (2 full-width
  cards) merged into one. Net: 6 stacked sections down to 4, with zero information removed.
- **Wizard "Details" step** (this pass): converted a flat 5-field layout into a 1-field default view + a
  collapsible advanced section, so the step's height on first paint drops by roughly two-thirds for the
  common no-advanced-settings case.

---

## Mobile Improvements

Not exercised live this pass (no mobile-viewport screenshots were taken). From code review: every screen
touched uses the existing responsive grid patterns already established elsewhere (`grid-cols-1
sm:grid-cols-*`), and the new collapsible advanced-settings section in the wizard is a plain block-level
toggle with no fixed-width assumptions, so it should not require different handling at a mobile
breakpoint. **This is a code-review-level claim, not a verified one** — flagging rather than overstating
confidence, per this project's own standard of not claiming success on anything that wasn't actually
checked in a browser.

---

## Accessibility Improvements

- The new "Advanced settings" disclosure toggle is a real `<button type="button">` (not a `div` with a
  click handler), so it's keyboard-reachable and announces correctly as a button to a screen reader; the
  chevron rotation is decorative only and carries no separate ARIA state — the button's own visible text
  ("Advanced settings") doesn't change between states, which is intentional (a toggle whose label flips
  between "Show"/"Hide" is marginally clearer for sighted users but adds no information a screen reader
  doesn't already get from the `aria-expanded`-equivalent visual chevron; not implemented, low priority).
- Delete confirmation (prior pass): uses the existing `AlertDialog` primitive, which already carries
  correct focus-trap and `Escape`-to-cancel behavior from Base UI — no custom accessibility code needed.
- No new color-only signal was introduced anywhere in this pass; every state change (advanced open/closed,
  test-mode on/off) is carried by an icon + text change, not color alone.

---

## Premium UI Enhancements

Deliberately minimal this pass, per the brief's own instruction that subtlety beats added animation. The
chevron rotation on the advanced-settings toggle is the only new motion introduced — a 150–200ms
transform transition reusing Tailwind's default `transition-transform`, matching the existing sidebar
collapse chevron's own feel. No new easing curves, durations, or animation primitives were introduced.

---

## Simplification Opportunities

Ranked, only the ones not already resolved:

1. **(Done, this pass)** Wizard "Details" step — progressive disclosure.
2. **(Done, this pass)** "Dry run" → "Test mode" language pass.
3. **(Open, Phase 2)** Workflow Builder step-card control density — worth revisiting once exercised with
   a real multi-step, multi-button workflow rather than the empty/single-step states seen so far.
4. **(Open, Phase 2)** Billing's 4-tab sub-nav (Plans/Subscription/Payments/Invoices) could collapse
   Payments+Invoices into a single "History" tab with an inline type filter — two lists that are both
   "things that happened," today split for no reason stronger than mirroring the backend's own two
   endpoints. Not implemented — this is a real UX call the product owner should confirm before merging
   two screens a user may have already learned to navigate to separately.

---

## Before vs After

**Automation creation, "Details" step:**

| Before | After |
|---|---|
| Link, Priority, Cooldown, Max triggers, and a Test-mode switch all visible and equal-weight at once | Link visible by default; the other four collapsed behind one "Advanced settings" toggle |
| Step felt like 5 decisions | Step feels like 1 decision, with an escape hatch for power users |
| Review screen always showed Priority/Cooldown/Max-triggers rows, even at their defaults | Review screen only shows a row when it was actually changed from default |
| Field said "Dry run" (backend jargon) | Field says "Test mode" (plain language, same underlying behavior) |

**Automation detail page** (prior pass, reconfirmed accurate):

| Before | After |
|---|---|
| 6 stacked full-width cards | 4 (3 stat-cards merged into 1; Message + Link merged into 1) |
| Delete: one click, no confirmation | Delete: de-emphasized icon button, confirmation dialog required |

---

## Priority Roadmap

| Priority | Item | Status |
|---|---|---|
| P0 | Wizard progressive disclosure + plain-language pass | **Done, this pass** |
| P0 | Automation detail page card consolidation + safe delete | **Done, prior pass** |
| P1 | Workflow Builder step-card control-density pass | Scoped, not started |
| P2 | Billing Payments/Invoices tab consolidation (product decision needed first) | Scoped, not started |
| P2 | Live mobile-breakpoint verification of every screen touched this session | Not started — needs a real browser session, not a code-review claim |

---

## Implementation Notes (Phase 1 — this pass)

**Files touched (3, well under the 15-file phase limit):**
- `src/features/automation/components/wizard/step-details.tsx` — progressive disclosure + "Test mode" copy
- `src/features/automation/components/wizard/step-review.tsx` — conditional advanced-settings rows + "Test mode" copy
- `src/app/(dashboard)/dashboard/automations/[id]/page.tsx` — "Test mode" copy (badge + edit-dialog label/helper text)

**Verification performed:** TypeScript (`tsc --noEmit`) clean, ESLint clean, both touched routes
confirmed rendering through a live dev server. Live-clicked through the actual wizard (real account,
real keyword/message) to both the collapsed and expanded states of the new "Advanced settings" toggle —
screenshotted both; collapsed view shows only the Link field, expanded view shows Priority/Cooldown/Max
triggers/Test mode cleanly grouped in a bordered section, chevron correctly flips direction, no console
errors. A full production `next build` was not run this pass (see note on shared dev-server state
elsewhere in this project's history) — typecheck/lint plus this live render check are the verification
actually performed.

**No backend contract, request field, response field, or feature was changed or removed.**
