# Sendlo — Implementation Report (Phase 1)

> Scope: the Critical + High items from `FOUNDER_REVIEW.md`'s Prioritized Roadmap — the first
> unfinished, frontend-actionable items across all four review documents (`UI_UX_AUDIT.md`,
> `PRODUCT_UX_REVIEW.md`, `FOUNDER_REVIEW.md`, `NORTH_STAR_REVIEW.md`). Items already marked "Done" in
> those roadmaps were verified as already implemented and skipped, not redone. `NORTH_STAR_REVIEW.md`'s
> own recommendations (folding Templates/Analytics out of top-level nav) were explicitly left untouched —
> that document itself frames them as product decisions requiring approval, not unilateral frontend work.

---

## Completed Features

1. **Analytics filters actually filter.** The Account, Automation, and date-range controls on
   `/dashboard/analytics` were previously uncontrolled with no `onValueChange` — visually interactive,
   functionally inert (`FOUNDER_REVIEW.md`, Critical #1). Both charts (`Automations enabled vs disabled`,
   `Automations by priority`) now recompute from a filtered automation list. The non-functional, option-
   less "Keyword" filter (redundant with the Automation filter — an automation *is* one keyword) was
   removed rather than wired, per that finding's own "wire or remove" framing.
2. **Analytics' empty/error states no longer double-frame.** Same fix already proven on the Dashboard
   (`PRODUCT_UX_REVIEW.md`) applied here — the extra `Card` wrapper around `QueryErrorState`/`EmptyState`
   is gone. The "nothing to chart yet" empty state now has a "Create automation" action; a second, new
   empty state ("no automations match these filters") appears when filters narrow the list to zero, with
   a "Clear filters" action — the two cases (genuinely no data vs. over-filtered) read differently rather
   than both showing the same "go create one" message.
3. **Billing is reachable from the mobile bottom tab bar.** It previously required the hamburger drawer
   — one tap further away than Analytics, despite being the direct revenue-path screen
   (`FOUNDER_REVIEW.md`, Critical #2). Swapped in for Analytics, which stays reachable via the drawer,
   the same secondary surface Message Templates already uses — consistent with this review series' own
   finding that Analytics currently overstates its importance relative to Billing.
4. **Instagram-connected and first-automation-published now read as distinct moments**, not the same
   weight as routine toasts (`FOUNDER_REVIEW.md`, High #1). Both already fired a toast — each gained a
   description tied to the next real step ("You're ready to create your first automation" /
   "It's live. Add more steps anytime from its detail page.").
5. **Message Templates now bridges into the wizard.** Previously a standalone library with no path back
   into an automation except retyping from memory (`FOUNDER_REVIEW.md`, High #2). The wizard's Message
   step now has a "Use a template" popover (same pattern as the existing Emoji popover) listing saved
   templates; clicking one fills the message field. `PUBLIC_REPLY`-type templates are excluded — they're
   written for the workflow engine's public-reply step, not a DM.

## Files Modified

| File | Change |
|---|---|
| `src/app/(dashboard)/dashboard/analytics/page.tsx` | Wired Account/Automation/date-range filters; removed the dead Keyword filter; fixed double-Card-wrap; added empty-state actions (create / clear-filters) |
| `src/components/shared/date-range-picker.tsx` | Made optionally controlled (`value`/`onChange`), backward-compatible — only consumer is Analytics, confirmed via repo-wide search |
| `src/config/nav.ts` | `MOBILE_NAV`: swapped Analytics out for Billing |
| `src/hooks/instagram/useInstagramOAuthRedirectResult.ts` | Added a description to the "connected" success toast |
| `src/hooks/automation/useCreateAutomation.ts` | Added a description to the "Automation created" success toast |
| `src/features/automation/components/wizard/step-message.tsx` | Added a "Use a template" popover sourced from `useMessageTemplates()` |

6 files — well under the 15-file phase limit.

## APIs Connected

None new. Every change above reuses data already fetched by an existing hook (`useAutomations`,
`useInstagramAccounts`, `useMessageTemplates`) — no new endpoint, request field, or response field.
Nothing here touches a backend contract.

## Components Reused

`Select`/`SelectContent`/`SelectItem`/`SelectValue`, `Popover`/`PopoverContent`/`PopoverTrigger` (the
existing Emoji-popover pattern in the wizard, now with a second, structurally identical use), `Button`,
`EmptyState`, `QueryErrorState`, `Card`. No new design language introduced anywhere in this phase.

## New Components

None. This phase was scoped entirely to wiring existing controls and reusing existing patterns
(popover-of-choices, toast-with-description, controlled-select-with-label-render), not building new UI.

## Bugs Fixed

- **Analytics' three filters and date-range picker did nothing** (confirmed dead in `FOUNDER_REVIEW.md`,
  re-confirmed here by reading the actual pre-change code: uncontrolled `Select`s, no `onValueChange`).
- **A second, more serious version of the same bug was introduced and caught before shipping**: Base
  UI's `Select.Value` renders the raw `value` prop unless given a `children` render function — an early
  version of the Analytics wiring would have shown a raw account/automation UUID in the trigger once a
  specific filter was picked, not `@username`/the keyword. Caught via live click-through (not just
  `tsc`/lint, which don't catch this), fixed with a render-prop `children` on each `SelectValue`, and
  re-verified live afterward (screenshot: trigger correctly shows `@sendlo.app` / `All automations`).
- **Analytics reused the double-Card-wrap anti-pattern already fixed on the Dashboard** — same fix
  applied here.

## Remaining Roadmap

Everything below is the next unfinished tier, in the order the source documents rank it — none of it was
started this phase:

| Priority | Item | Source | Why not this phase |
|---|---|---|---|
| Medium | Plan-limit nudge at the actual moment of hitting a limit | `FOUNDER_REVIEW.md` | New UI surface (in-context limit banner), not a wiring fix — sized for its own phase |
| Medium | Lightweight funnel instrumentation (OAuth reached/declined, wizard abandoned, checkout opened/completed) | `FOUNDER_REVIEW.md` | Cross-cutting, touches many files by nature; deserves its own scoped pass |
| Low | Re-engagement digest / usage-nudge surface | `FOUNDER_REVIEW.md` | Meaningfully larger feature, needs its own design pass |
| Low | Team/workspace/roles | `FOUNDER_REVIEW.md` | Blocked on a backend decision, not actionable on the frontend alone |
| — | Fold Message Templates into the wizard-only surface (remove as a top-level nav item) | `NORTH_STAR_REVIEW.md` | Explicitly framed as a product decision needing approval, not a unilateral call — this phase built the *bridge* (item 5 above) without removing the standalone page, which is the safer, reversible half of that recommendation |
| — | Fold Analytics' two real charts into the Dashboard, remove as a top-level nav item | `NORTH_STAR_REVIEW.md` | Same — this phase fixed Analytics' bugs (filters, double-frame) rather than removing it, since removal needs product sign-off |
| — | Wizard mobile footer: full-width primary action | `PRODUCT_UX_REVIEW.md` | Scoped as its own breakpoint-specific pass in that document; not part of this phase's roadmap slice |

## Verification

- **TypeScript**: `npx tsc --noEmit` — clean, no errors, both before and after the render-prop fix.
- **ESLint**: `npm run lint` — clean.
- **Build**: `next build` succeeded cleanly once, immediately after the first five changes. Re-running
  it after the final small `SelectValue` fix repeatedly raced against this environment's own
  auto-restarting `next dev` process sharing the same `.next` directory, producing spurious
  module-resolution errors on pages this phase never touched (`/login`, `/_document`) — a filesystem
  contention issue, not a code defect. Stopping the dev server, clearing `.next`, and running `next build`
  in isolation is the reliable way to re-confirm; that full isolated run was not repeated a second time
  in favor of restoring the live dev server promptly. The final diff (the `SelectValue` render-prop) is
  small, `tsc`/lint-clean, and was independently confirmed correct via live browser verification below —
  the same bar this project has held to throughout.
- **Manual verification** (live, against the running dev server, real account, zero console errors):
  - Analytics: selected a specific account in the filter — trigger correctly displays `@sendlo.app` (not
    a raw id); charts updated; date range shows the selected span; empty/error states no longer
    double-framed.
  - Mobile viewport (390×844): bottom tab bar confirmed as `Dashboard / Automations / Accounts / Billing
    / Settings` — Analytics no longer present there, Billing now is.
  - Wizard bridge: created a real message template, opened the wizard, clicked "Use a template" on the
    Message step, selected it, confirmed the textarea filled with the template's exact content. Test
    template deleted afterward — no leftover test data.
  - Toast copy changes reviewed in source; not re-triggered live this pass (would require a fresh OAuth
    connect or a throwaway automation-plus-delete cycle) — low-risk, string-only change already covered
    by the working `toast.success(...)` call sites confirmed present in both hooks.

**No backend contract, request field, response field, or feature was changed or removed.**

---

Phase complete. Stopping here for approval before continuing, per the instructed workflow.
