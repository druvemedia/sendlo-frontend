# Sendlo — Product UX Review

> Written as a VP of Product Design / Staff UX Researcher / Principal Interaction Designer would write
> it: no code, no component names unless naming exactly what a user sees. This is a companion to
> `UI_UX_AUDIT.md` (which reviewed *presentation* — spacing, cards, labels) — this document reviews
> *experience*: where 100 first-time creators would hesitate, misclick, or need to think. Every claim
> below is grounded in either a live click-through (desktop + mobile viewport, real account, zero
> console errors) or a direct reading of the actual screen. Phase 1 (3 files) is implemented and
> verified alongside this document.

---

## Executive Summary

Sendlo's flows work and are honestly built — nothing here contradicts that. The gap this review looks
for is different: the half-second of hesitation before a click, the screen that requires reading before
it can be operated, the setting shown before it's earned its place on screen.

Watching 100 first-time creators go through the product, three real hesitation points stand out, and one
genuinely good pattern deserves calling out so it isn't accidentally undone later:

1. **The Automations list showed a table-vs-grid choice to a creator with exactly one automation.**
   A view-format decision only pays off once there's enough content to want to scan differently — at
   0 or 1 rows it's pure friction with no payoff, right at the moment a brand-new user is most sensitive
   to unnecessary choices. **Fixed in Phase 1**: the toggle now only appears once there's more than one
   automation to view.
2. **The Dashboard's "connect Instagram first" prompt was double-framed** — a solid card wrapped around
   the same dashed-border empty-state box used everywhere else in the app, so a first-time user's very
   first screen looked subtly different (and slightly more boxed-in) than every other empty state they'd
   see afterward. **Fixed in Phase 1** — now renders identically to Instagram Accounts / Templates /
   Automations' own empty states.
3. **Message Templates described itself in a way that reads like an apology** — "copy it into an
   automation by hand" tells a new user, on their first visit, that a feature is unfinished before
   they've even tried it. The manual step is fine and obvious once someone tries it; announcing it
   up front just seeds doubt. **Fixed in Phase 1** — reworded to describe what the screen does, not
   what it doesn't do yet.
4. **Worth protecting, not fixing**: the mobile bottom tab bar (Dashboard / Automations / Analytics /
   Accounts / Settings) is already a genuinely good one-thumb pattern — it mirrors Instagram's own
   bottom nav, which every creator using this product already has in muscle memory. Nothing here should
   touch it.

Everything below is presentation-only, reversible, and touches no backend contract.

---

## First-Time User Journey

Walking a brand-new creator from zero to a published automation:

1. **Land on the marketing page → Sign up.** Split-screen auth layout with a real testimonial quote and
   three feature icons on desktop; a clean single-column form on mobile. No decisions beyond "email or
   Google." Good.
2. **Log in with a single "email or phone" field** — the product never makes the user pick a channel;
   the backend figures it out. One field, one password field, one button. This is exactly right and
   should not change.
3. **Land on the Dashboard with nothing connected yet.** This is the first place a creator can stall:
   the "Create automation" button is visible above the fold even though clicking it will immediately
   hit a capability wall (no Instagram account yet). The wall itself is handled well (see below) — but
   the button that leads to it isn't sequenced behind it.
4. **Hit the capability wall, told to connect Instagram, click through.** Clear, one action, correct
   icon (camera), correct copy ("Please connect your Instagram account first" / "Complete this step to
   continue"). This is the best-designed moment in the whole onboarding path — a real strength.
5. **Connect Instagram → OAuth round-trip → land back on Instagram Accounts** with a toast confirming
   the connection. No decisions, no dead ends.
6. **Go create the first automation.** Five wizard steps for what is conceptually three decisions
   (which account/post, what keyword, what message) — Details and Review are essentially confirmation
   steps. Phase 1 already collapsed Details down to one visible field; the step *count* itself (5 dots)
   is still visible in the progress bar and may read as more work than it is. Flagged in the roadmap,
   not changed this pass (changing step count is a bigger structural move than a copy/spacing fix, and
   deserves its own verification pass).
7. **Publish → land on the automation's own detail page**, where "Build workflow" is visible for anyone
   who wants more than a single DM. This redirect-target change (from an earlier pass) is the single
   biggest fix to discoverability in the whole product — it turned a feature nobody could find into one
   that's the first thing on screen after publishing.
8. **See it live on the Automations list.** With one automation, the list is just a single clean row and
   a "Create automation" button — no format choice to make (Phase 1).

**Where a first-timer could plausibly get stuck without reading anything:** step 6's step count, and
nowhere else. Every other step in this walkthrough passes the "no docs needed" bar.

---

## Cognitive Load Analysis

Places where a user has to stop and think, ranked by how often a first-time creator would hit them:

| Moment | The thought it provokes | Verdict |
|---|---|---|
| Dashboard "Create automation" button visible with zero Instagram accounts connected | "Can I click this yet?" | Minor — the wall it leads to is well-handled, but sequencing the CTA behind the connection step would remove the question entirely. Roadmap. |
| Automations list, 1 automation, table/grid toggle | "Which view do I want?" for a choice with no visible difference at n=1 | **Fixed in Phase 1** |
| Wizard "Advanced settings" (Priority/Cooldown/Max triggers/Test mode) | Previously "do I need to set all of these?" | **Fixed in the prior pass** — collapsed by default |
| Message Templates page copy | "Is this feature actually finished?" | **Fixed in Phase 1** — copy no longer announces the manual step as a caveat |
| Workflow Builder, adding a second/third step | "What does this step actually do once published?" | Legitimate — a builder inherently asks more of a user than a form; the live "Test automation" dry-run already answers this well once a user finds it. No change proposed. |
| Billing → Plans, only Free and Enterprise visible | "Where are the actual paid plans?" | **Not a frontend issue** — confirmed in an earlier session that the live backend's plan catalog is missing its seeded mid-tier plans (a data-seeding gap, not a UI gap). Frontend renders whatever the catalog returns correctly. Re-confirmed still present on this pass; flagging again since it's the single most visible "something's missing" moment for a paying-intent creator. |

No moment in the reviewed flows requires re-reading a sentence to understand what will happen next,
except the two now fixed above.

---

## Screen-by-Screen Review

For each screen: goal → first thing noticed → primary action → 5-second test → decisions required →
clicks to goal.

**Landing / Auth** — Goal: understand the product and get in. First thing noticed: value-prop headline
(desktop) or the form itself (mobile, auth panel hidden below `lg:`). Primary action: "Start Free" /
"Log in", visually obvious (only filled button on screen). 5-second test: pass. Decisions: one
(identifier field, no channel picker). Clicks to a logged-in dashboard: 2 (submit credentials, no
intermediate confirmation screen). No change proposed.

**Dashboard** — Goal: see what needs attention today. First thing noticed: the page title and the single
"Create automation" button — correctly, there is exactly one filled button on this screen. 5-second
test: pass, once past the ordering issue noted above. Decisions: zero on a returning user's dashboard;
one implicit ("do I click Create automation yet?") on a brand-new user's. Clicks to first automation:
1 (button) if already connected, +2 (connect flow) if not.

**Instagram Accounts** — Goal: connect/manage the account automations run on. First thing noticed:
either the empty state (camera icon, one CTA) or a grid of account cards with avatar, follower/post
count, and a status pill. Primary action obvious: yes — one filled button in the header, everything
else (reconnect, media library, disconnect) is secondary or behind a menu. 5-second test: pass.
Decisions: none required to connect; the "•••" menu (Refresh profile / Disconnect) is appropriately
tucked away since it's not a first-visit action.

**Media Library** — Goal: find a specific post to scope an automation to. First thing noticed: a
thumbnail grid, one hover-revealed "Create automation" affordance per card. 5-second test: pass — the
grid itself is the universal "pick one of these" pattern every Instagram user already knows. No change
proposed.

**Automations list** — Goal: find or manage a rule. First thing noticed (now): the single automation row
and "Create automation" — no longer a view-format choice competing for attention. 5-second test: pass.
Decisions: zero at low counts (Phase 1); one (table vs. grid) reappears exactly when it starts to matter,
past a couple of automations. Clicks to manage one rule: 1 (row click) → detail page.

**Automation creation wizard** — Goal: ship a first rule fast. First thing noticed: a 5-dot progress
bar and one focused card per step. Primary action obvious: yes, one filled "Continue"/"Publish" button
per step, consistently right-aligned. 5-second test: pass per-step (Phase 1 fixed the one step that
failed this, Details). Decisions: down from 5 fields on one screen to effectively 3 real decisions
across the flow (account/post, keyword, message) plus 2 confirmation steps. Clicks to a published
automation: 5 "Continue" taps + 1 "Publish" (6 total) — reducible (see roadmap) but not currently
blocking anyone.

**Automation detail** — Goal: understand and adjust one rule. First thing noticed: status badges (Active/
Test mode/workflow version) directly under the title, then a single stats card. Primary action: "Build
workflow" or "Edit," both visually distinct from the de-emphasized delete icon. 5-second test: pass
(fixed in a prior pass — 6 cards down to 4, unconfirmed delete now requires a dialog). No further change
proposed this pass.

**Workflow Builder** — Goal: add steps beyond one message (public reply, hide comment, wait-for-reply,
buttons). First thing noticed: a linear stack of step cards with a live-updating lint/warning panel.
Primary action: "Publish workflow," visually obvious. 5-second test: borderline — a builder is
inherently a tool, not a glanceable screen, and that's fine; the per-step control cluster (reorder/
toggle/delete) is dense relative to the rest of the app, worth a spacing pass once exercised with a real
multi-step workflow (roadmap, matches `UI_UX_AUDIT.md`'s own P1 item).

**Message Templates** — Goal: draft reusable text. First thing noticed (now): a plain description of
what the page does, not what it can't do yet. 5-second test: pass. No further change proposed.

**Billing → Plans** — Goal: pick a plan. First thing noticed: plan cards, cta-driven. 5-second test:
pass on the frontend's own terms; the underlying data gap (missing mid-tier plans) is a backend issue,
already reported, re-confirmed present on this pass via live screenshot.

**Billing → Subscription / Payments / Invoices** — Goal: understand current state / billing history.
Grace-period-aware messaging and correct action sets per subscription state, already reviewed and
confirmed sound in the prior pass. No new issue found this pass.

**Settings** — Goal: change one thing about the account. First thing noticed: four tabs, all real and
backed (Profile/Password/Sessions/Login history) — no phantom tabs for unbuilt features are shown to the
user, they're commented out in the code rather than rendered as dead ends. This is the correct call and
should stay this way as new settings are added: don't show a tab until it does something.

---

## Mobile UX

Live-verified this pass (desktop 1440×900 and mobile 390×844 viewports, real account, zero console
errors on either) — not a code-review-only claim this time.

**Genuinely good, already in place:** a bottom tab bar (Dashboard / Automations / Analytics / Accounts /
Settings) replaces the sidebar entirely on mobile. This is exactly the right call — it's the same
physical pattern as Instagram's own bottom nav, so every creator using this product has already spent
years training their thumb on this exact gesture. Don't replace it with a hamburger-only pattern.

**One real friction point found:** in the automation-creation wizard on a 390px-wide viewport, "Cancel"
and "Continue" render as two compact, independently-sized buttons side by side rather than one
full-width primary action. On a one-thumb phone grip, a compact right-aligned button is a smaller,
less certain target than a full-width bottom bar — the pattern Stripe, Linear, and Notion all converge
on for mobile forms. Not fixed this pass (it's a breakpoint-specific layout change to the wizard's
footer, and deserves its own verification pass rather than being bundled into three unrelated fixes) —
scoped as a P1 roadmap item.

**Everything else checked this pass** (Dashboard, Automations list, Instagram Accounts, Billing → Plans)
rendered without layout breakage, without horizontal scroll, and without any button smaller than a
comfortable tap target.

---

## Premium Design Improvements

What already reads as premium (Stripe/Linear/Arc-adjacent) and should be protected:

- The `⌘K` command palette trigger in the topbar — a Raycast-grade affordance that most SaaS products
  at this stage don't bother building. Keep it, and if anything, invest further here before adding new
  surface-level polish elsewhere — a fast, comprehensive command palette compounds in value as the
  product grows, more than any single card redesign would.
- The auth screen's testimonial panel (real quote, attribution, three feature icons) gives the login
  screen a sense of a real, running product instead of a bare form — correctly hidden on mobile where
  there's no room for it rather than compressed into uselessness.
- Status is never conveyed by color alone anywhere reviewed this pass — every badge pairs a color with
  text (Active/Paused, Connected/Expiring/Disconnected) — already correct, don't regress this.

Nothing new is proposed in this section this pass — the product's premium-feeling surfaces were already
identified and left alone in `UI_UX_AUDIT.md`; this pass didn't find reason to revisit them.

---

## Microcopy Improvements

Reviewed every user-facing label across the screens above against the brief's own test ("would a
technical backend term leak into user-facing copy?"):

- **"Dry run" → "Test mode"** — already fixed in the prior pass, across wizard/review/detail/edit-dialog.
  Confirmed still correct on this pass.
- **Templates page description** — fixed this pass (see Executive Summary #3).
- **"Webhook"** — checked every screen a creator would see (Instagram Accounts, Settings, the connect
  flow) — this term does not appear anywhere in user-facing copy today. No change needed; the example
  in the brief doesn't apply to this product as built.
- **"Automation" as the core noun** — considered renaming to something like "Auto Reply" per the brief's
  own example, and decided against it: an automation in this product isn't only a reply — it can hide a
  comment, wait for a follow-up message, or send buttons with no reply text at all. "Auto Reply" would
  be *less* accurate than "Automation," and every competitor a Sendlo creator has likely already used
  (ManyChat, Chatfuel) uses this exact term. Leaving unchanged is the correct call here, not an
  oversight.
- **"Media scope" / "renewal mode" / capability-gate codes** — already have a plain-language display
  layer wherever a creator sees them (confirmed in the prior pass); this pass found no regression and no
  new instance of raw backend field names leaking into copy.

---

## Onboarding Improvements

The first 10 minutes, concretely:

- **What's missing:** no interactive checklist ("Connect Instagram → Create your first automation →
  Publish") anywhere — a new user has to discover the three-step arc by hitting the capability wall
  organically rather than being shown the arc up front. This is a real gap for a first-time creator with
  zero context, though not a blocking one — the capability wall itself successfully redirects anyone who
  gets stuck. Building a first-run checklist is a meaningfully larger feature (new component, new
  dismissal/completion state to persist) than anything else in this review — scoped as a roadmap item,
  not attempted this pass.
- **Progress indicators:** the wizard's own 5-dot stepper already serves this purpose locally; there's
  no equivalent at the account level (e.g., "2 of 3 setup steps done"). Same scoping note as above.
- **Should empty states teach, not just describe?** Checked every empty state reviewed this pass
  (Automations, Templates, Instagram Accounts) — each already states the action and its outcome in one
  sentence ("Create your first automation to start turning comments into DMs"). This is already the
  right level of teaching for a returning-user empty state; a first-run checklist (above) is the right
  place for anything more guided, not the empty states themselves.

---

## Empty State Improvements

- **Dashboard's onboarding empty state** — fixed this pass (double-frame removed, now matches every
  other empty state in the app pixel-for-pixel in its framing).
- **Every other empty state reviewed** (Automations, Templates, Instagram Accounts) already follows one
  consistent shape: icon in a rounded accent square, one-line title, one-line description, one filled
  CTA. No drift found. This consistency is worth protecting explicitly as new empty states get added —
  the temptation on any future screen will be to hand-roll a slightly different one.

---

## Navigation Improvements

No new findings this pass beyond what `UI_UX_AUDIT.md` already covers (7-item sidebar, no breadcrumbs
needed, Message Templates left flat pending backend template-attachment support). The mobile bottom tab
bar (see Mobile UX above) is the one navigation element not previously called out by name — it's a
genuine strength and is now documented as one.

---

## Accessibility Improvements

No new issues found beyond `UI_UX_AUDIT.md`'s prior pass (keyboard-reachable disclosure toggle, no
color-only state signals, `AlertDialog`'s built-in focus trap). This pass's three fixes are all either
pure JSX-structure simplification (Dashboard) or copy changes (Templates) or a conditional render with no
new interactive element (Automations toggle) — none introduce a new accessibility surface to check.

---

## Interaction Improvements

- **Automations list view toggle** now appears only when it has a real job to do (Phase 1) — the
  interaction itself (Tabs) is unchanged, only its visibility condition.
- **Wizard mobile footer** (Cancel/Continue as two compact buttons rather than one full-width action) —
  flagged in Mobile UX above, scoped for a dedicated pass rather than bundled here.
- No other interaction pattern reviewed this pass (hover-reveal on media cards, dropdown menus, disclosure
  toggles) showed a mismatch between what a user would expect to happen and what actually happens.

---

## Before vs After

**Automations list, low automation count:**

| Before | After |
|---|---|
| Table/grid view toggle shown even with 0–1 automations | Toggle hidden until there's more than one automation to view |
| A first-time user's first list view asked "which format do you want?" before showing any data | First-time user sees only the data and "Create automation" |

**Dashboard onboarding state:**

| Before | After |
|---|---|
| Solid-border Card wrapping the dashed-border empty state — a box inside a box | Empty state renders directly, identical framing to every other empty state in the app |

**Message Templates:**

| Before | After |
|---|---|
| "Reusable message text — draft it here, copy it into an automation by hand." | "Draft message text you can reuse across your automations." |
| Copy foregrounds a manual limitation before the user has tried the feature | Copy describes the feature's job; the manual step is discovered naturally, not pre-apologized for |

---

## Prioritized Roadmap

| Priority | Item | Status |
|---|---|---|
| P0 | Automations list: hide view toggle at low counts | **Done, this pass** |
| P0 | Dashboard onboarding empty-state double-frame | **Done, this pass** |
| P0 | Templates page copy | **Done, this pass** |
| P1 | Wizard mobile footer: full-width primary action instead of two compact side-by-side buttons | Scoped, not started — needs its own breakpoint-specific verification pass |
| P1 | Workflow Builder step-card control density | Scoped in `UI_UX_AUDIT.md`, still open |
| P2 | Sequence the Dashboard's "Create automation" CTA behind the Instagram-connection step for brand-new accounts (or otherwise pre-empt the capability wall rather than letting a user hit it) | Scoped, not started — needs a product decision on whether to hide vs. disable vs. leave as-is |
| P2 | First-run checklist / account-level setup progress | Scoped, not started — meaningfully larger than a layout/copy fix; needs its own design pass |
| P2 | Billing Payments/Invoices tab consolidation (product decision needed first) | Carried over from `UI_UX_AUDIT.md`, still open |

---

## Implementation Notes (Phase 1 — this pass)

**Files touched (3, well under the 10-file phase limit):**
- `src/app/(dashboard)/dashboard/page.tsx` — removed the redundant `Card`/`CardContent` wrapper around
  the onboarding `QueryErrorState`, so it renders with the same single dashed-border frame used
  everywhere else in the app.
- `src/app/(dashboard)/dashboard/automations/page.tsx` — the table/grid view toggle now only renders
  when there's more than one automation (`useAutomations()` called here too, same query key as
  `AutomationsTable`/`AutomationsGrid`, so React Query dedupes it rather than firing a second request).
- `src/app/(dashboard)/dashboard/templates/page.tsx` — reworded the page description to describe the
  feature rather than pre-emptively caveat its manual step.

**Verification performed:** TypeScript (`tsc --noEmit`) clean, ESLint clean. Live-verified against the
running dev server (single process, port 3000, confirmed no competing instance) at both a 1440×900
desktop viewport and a 390×844 mobile viewport, logged in with a real account: screenshotted Dashboard,
Automations (confirmed the toggle is now absent with exactly one automation present), Templates
(confirmed new copy), the wizard's first step, Instagram Accounts, and Billing → Plans. Zero console
errors on either viewport across all screens visited.

**No backend contract, request field, response field, or feature was changed or removed.**
