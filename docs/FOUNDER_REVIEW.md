# Sendlo — Founder Review

> No code, no React, no implementation. One question drives every section below: *if this were the
> best creator-automation product in the world, what would still feel unfinished?* Every claim is
> grounded in the actual screens and code paths reviewed in `UI_UX_AUDIT.md` and
> `PRODUCT_UX_REVIEW.md`, plus three findings new to this pass (below) confirmed by reading the actual
> Analytics page and nav configuration rather than assumed. Nothing here is implemented — this is the
> review only, ranked so the next implementation phase can pick it up deliberately rather than
> alphabetically.

---

## Three things this pass found that the two prior reviews didn't

Worth surfacing before the section-by-section review, because they're concrete and none of them were
caught before:

1. **The Analytics page has three filter dropdowns (Account / Automation / Keyword) and a date-range
   picker that don't filter anything.** Every one of them is an uncontrolled `Select` with a
   `defaultValue` and no `onValueChange` wired to the two charts below — the charts always render from
   the full, unfiltered automation list regardless of what's selected. A control that looks interactive
   and silently does nothing is one of the fastest ways to lose a technical creator's trust — the exact
   kind of creator (10k–1M followers) most likely to actually click a filter to check their top
   automation's numbers.
2. **Billing and Message Templates are missing from the mobile bottom tab bar.** They're still reachable
   — both are in the hamburger drawer the same screens also expose — but that means mobile navigation
   currently runs on two different surfaces at once (a persistent 5-item bottom bar, plus a secondary
   drawer with all 7). Billing being the one demoted to the secondary surface is the part worth a
   founder's attention specifically: it's the screen a lapsing subscriber needs to reach fastest, and
   it's currently one tap further away than Analytics.
3. **Analytics reuses the exact double-framed Card-wrapping-EmptyState pattern that was just fixed on
   the Dashboard.** Same bug, same fix already proven correct elsewhere, just not yet applied here — this
   isn't a new design problem, it's a rollout gap.

None of these are large. All three are the kind of thing that, left alone, quietly caps how premium the
product can feel — a filter that does nothing is a small thing until the exact creator you most want to
retain is the one who tries it.

---

## Emotion Review

What a creator feels, screen by screen, if the flow goes right:

| Screen | Intended emotion | Actual, as built |
|---|---|---|
| Login | Confidence | Matches — single field, no friction, real testimonial on desktop |
| Instagram connected | Relief / accomplishment (this is the hardest technical step in the whole product) | Undersold — a toast, same visual weight as any other toast in the app |
| First automation published | Achievement | Undersold — a generic "Automation created" toast, then a silent navigation to the detail page |
| Automation detail, workflow attached | Mastery ("I built something real") | Matches — badges, real data, clear next actions |
| Billing / upgrade | Trust, not pressure | Matches — `display.cta`-driven, no invented urgency |
| Analytics | Insight | **Undermined** — the filters that would make this feel like real insight don't work |
| Error states | Recovery, not blame | Matches — every error reviewed names what to do next, never just "something broke" |

The pattern across the two undersold rows: **the two hardest, most emotionally significant actions in
the entire product — connecting a real Instagram account, and shipping a first automation — are
currently acknowledged with the same weight as routine actions** ("profile refreshed," "template
created"). Nothing about this needs confetti. It needs those two specific moments to look and read like
they know they're a bigger deal than the rest.

---

## Trust Review

- **Dead filters on Analytics** (above) is the single largest trust risk found this pass — a control
  that visibly does nothing is worse for trust than not having the control at all.
- **Anti-enumeration login copy** ("Invalid email/phone or password" for every failure mode) is a
  correct trust/security trade — already right, don't change it even though it's slightly less helpful
  to a user who mistyped their identifier.
- **Grace-period billing messaging** (reviewed previously) already tells a lapsing subscriber exactly
  what state they're in and what happens next — this is exactly the kind of honesty that builds trust
  in a billing flow, and it's already there.
- **No funnel or usage analytics exist for the product itself** (as distinct from the per-account
  automation stats on the Analytics page) — meaning nothing in this review, or any future one, can
  currently answer "where do real users actually drop off" with data. That's a Trust/Conversion-review
  limitation worth naming directly rather than working around with invented numbers.

---

## Delight Review

Sendlo is intentionally restrained — that restraint is a strength worth protecting, not a gap to fill
with animation. The two places delight would compound rather than distract:

- The Instagram-connected moment and the first-automation-published moment (see Emotion Review) — both
  already have a natural "success" beat in the code (a toast fires either way); the opportunity is
  making that specific beat feel distinct, not adding delight everywhere.
- The empty states already do quiet, functional delight well (a friendly one-liner, not corporate
  copy) — "Create your first automation to start turning comments into DMs" already sounds like a
  person wrote it. Keep that voice as new empty states get added, including the one Analytics is
  currently missing (see below).

Nowhere in this product needs confetti, a mascot, or a loading-screen joke. The brand voice already
present in the empty-state copy is the right amount of personality for this product.

---

## Activation Review

Time-to-first-automation, walked concretely: sign up → connect Instagram (one OAuth round trip) →
5-step wizard → publish. Every step is a single, obvious action; nothing requires re-reading. A
motivated creator can realistically do this in well under 3 minutes on the frontend's own terms — the
actual bottleneck for a real cohort would be Meta's own OAuth consent screen and Instagram account-type
requirements (Business/Creator only), which are entirely outside this product's control.

The one activation lever genuinely worth a founder's attention: **there is no template-to-wizard
bridge.** A creator who visits Message Templates first (because it's the third item in the sidebar, above
Instagram Accounts) can draft message text there, then has no way to bring it into the wizard's Message
step except retyping from memory. This doesn't require any backend change — the wizard already has
access to the same template list Templates does — it's a pure frontend gap, and closing it would turn a
side page that currently produces orphaned drafts into one that shortens time-to-first-automation for
anyone who uses it. Ranked below.

---

## Retention Review

Nothing in the reviewed screens actively damages retention — the product doesn't nag, doesn't dark-pattern
a cancellation flow, and the grace-period billing messaging already gives a lapsing subscriber a clear
runway rather than an abrupt cutoff. The retention gap is an absence, not a defect: **no re-engagement
surface exists for a creator whose automation has been quietly running for weeks** — no "your top
automation this week" digest, no plan-usage-approaching-limit nudge beyond what billing already shows.
This is a real, meaningfully-sized feature (needs actual usage data over time, likely a notifications
surface), not a copy or layout fix — scoped, not sized for a quick pass.

---

## Conversion Review

Asked for directly: *of 1000 creators, how many reach "automation published," and where do the rest drop
off?* **This cannot be answered honestly today** — there is no funnel instrumentation anywhere in the
reviewed code (no analytics events fired on wizard-step-abandonment, OAuth-decline, or checkout-abandon).
Every other section of this review that touches "where do users get stuck" is necessarily built from
walking the flow personally, not from real drop-off data. The most valuable single addition for future
founder-level reviews of this product wouldn't be a UI change at all — it would be lightweight funnel
events at the handful of real decision points already identified across both prior reviews (OAuth
consent screen reached / declined, wizard step reached / abandoned, checkout opened / completed). Flagged
here because it changes what's possible to review next, not because it's a UI fix.

---

## Feature Discoverability Review

| Feature | Discoverable how | Verdict |
|---|---|---|
| Workflow Builder | One button on the automation detail page, first thing shown right after publishing | Good for anyone who stays on that page; invisible to anyone who navigates away first — no second surface reminds them later (e.g., nothing on the Automations list calls out "this one could do more") |
| Message Templates | Sidebar item, 3rd position | Reachable, but disconnected from the one place it would matter (the wizard) — see Activation Review |
| Media Library | Per-account action on Instagram Accounts, not a flat nav item | Correct call — it's a lens on one account, not its own destination |
| Analytics | Sidebar + mobile tab bar | Reachable everywhere; undermined once reached (dead filters) |
| Billing | Sidebar (bottom section) on desktop; hamburger drawer only on mobile, not the bottom tab bar | The one feature ranked "most discoverable" on desktop is the one demoted on mobile — see the top-of-document findings |

---

## Premium Feel Review

Already covered in detail in `PRODUCT_UX_REVIEW.md` (command palette, testimonial panel, consistent
status-badge language). Nothing new found this pass beyond the Analytics inconsistencies above — the
premium ceiling of this product is currently set by its most consistent screens (Billing, Automation
detail), and lowered slightly by its least consistent one (Analytics: dead filters, missing empty-state
action, the reintroduced double-frame).

---

## Psychology Review

Covered under Emotion and Trust above — the throughline across both: **the product is honest and calm
everywhere, which is correct, but doesn't yet differentiate its two highest-stakes moments (Instagram
connected, first automation published) from its routine ones.** That's the one psychology-level change
worth making, and it's small: distinct acknowledgment, not new mechanics.

---

## Microinteractions Review

Nothing broken. The one gap: Analytics' filter `Select`s have no visual "applied" state because they
don't apply anything — once wired, they should follow the same pattern already used correctly elsewhere
(e.g., the Automations list's own live-updating table on mutation).

---

## Business / Growth Review

- **Billing's demotion on mobile nav** (top of document) is the single item in this whole review with
  the most direct line to revenue — a lapsing or upgrade-intent creator on a phone has to find the
  hamburger drawer first.
- **Upgrade prompting** is already appropriately restrained (`display.cta`-driven plan cards, no
  invented urgency banners) — correct for this stage of the product; revisit only once real usage data
  (see Conversion Review) shows where creators actually hit plan limits.
- **The Free plan's limits are shown as a checklist on the Plans page** (1 Instagram account, 3
  automations, etc.) but there's no in-product moment where a creator is told *"you're at 3 of 3
  automations"* at the point they try to create a 4th — that's the actual upgrade trigger moment, and
  it currently only exists as a static list on a page they'd have to go looking for.

---

## Enterprise Readiness Review

Bounded entirely by the backend today, and already documented as such elsewhere in this project: no
workspace/team/role concept exists in auth-service, so there is no multi-seat account, no admin/member
distinction, and Settings correctly shows no phantom "Team" tab rather than a broken one. The Enterprise
plan itself resolves to "Contact Sales," which is the honest, correct frontend answer given the backend
has nothing more to offer today. This is a business decision (build team/roles in the backend, or stay
single-seat-per-account) rather than a frontend gap — nothing to action on the frontend until that
decision is made.

---

## Prioritized Roadmap

| Priority | Item | Why it's ranked here |
|---|---|---|
| **Critical** | Wire or remove the Analytics filter dropdowns | A visibly non-functional control is an active trust cost, not a neutral gap |
| **Critical** | Add Billing to the mobile bottom tab bar (swap for or alongside a lower-priority item) | Direct revenue-path screen currently one tap further away than Analytics on mobile |
| **High** | Give Instagram-connected and first-automation-published a distinct acknowledgment beyond a same-weight toast | The two highest-stakes onboarding moments currently look identical to routine actions |
| **High** | Bridge Message Templates into the wizard's Message step (insert existing template text, frontend-only) | Currently produces orphaned drafts; closes real time-to-first-automation |
| **High** | Fix Analytics' reintroduced double-frame + give its empty state an action, matching the pattern already fixed on Dashboard | Rollout gap, not a new design problem — same fix, one more screen |
| **Medium** | Add a plan-limit nudge at the actual moment of hitting a limit (e.g., 4th automation attempt on Free) | The real upgrade-trigger moment currently has no in-context signal |
| **Medium** | Lightweight funnel instrumentation at the real decision points (OAuth reached/declined, wizard step abandoned, checkout opened/completed) | Every future review of "where do users drop off" is currently a guess without this |
| **Low** | Re-engagement digest / usage-nudge surface | Real feature, correctly sized as its own project, not a quick pass |
| **Low** | Team/workspace/roles | Blocked on a backend decision, not a frontend gap |

---

**Nothing above has been implemented.** This is the review only — ranked so that if and when
implementation resumes, the Critical items (both concrete, both frontend-only, both under 5 files
combined) are the obvious place to start.
