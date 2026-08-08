# Sendlo — North Star Review

> A different kind of document than the three before it. `UI_UX_AUDIT.md`, `PRODUCT_UX_REVIEW.md`, and
> `FOUNDER_REVIEW.md` were all groundable in the literal product as it exists — every claim traced to a
> screen, a file, or a live click. This one asks a longer-horizon question — *what today's decisions
> cost later* — which by nature mixes two different kinds of claim. Read the labels: **[Grounded]**
> means traced to the actual code/schema, same bar as the prior three documents. **[Judgment]** means
> informed reasoning from the codebase plus general category knowledge, not something I can verify the
> way I verified everything before it. Nowhere does this document invent a specific number (usage %,
> revenue, competitor pricing) — where the honest answer is "no data exists to know this," it says so
> instead of guessing one.

---

## North Star Review: what today's decisions cost later

**[Grounded] The data model is Instagram-specific at the schema level, not just in the UI.** This is the
single most consequential finding in this document. It's not a copy issue or a nav issue — it's in the
actual field names: `Automation.instagram_account_id` (not `channel_account_id`), `instagram_media_id` /
`media_scope` with values `ALL_MEDIA` / `SPECIFIC_MEDIA` (a concept — "media" as in an Instagram post —
that has no equivalent on WhatsApp, SMS, or email), and a `HIDE_COMMENT` workflow step type that only
makes sense on a platform with public comments under a post. If Sendlo ever adds a second channel, none
of this renames cleanly — it requires an actual data migration (a `platform` discriminator column, a
step-type set that's either per-platform or deliberately narrowed to what's cross-platform), not a
find-and-replace. This is normal for a product that correctly built for its one real platform first
rather than speculatively generalizing — the point of naming it now is that it's the kind of decision
that's cheap to acknowledge today and expensive to unwind after 500 automations exist on top of it.

**[Grounded] List views have no pagination, search, or filtering at any scale.** The Automations table
renders every row returned by the API; the Instagram Accounts grid does the same. Fine, even good, at
the account counts seen in this review (one). At agency scale (see Enterprise UX below) this becomes the
first thing that visibly breaks, not a slow degradation — a 200-row unpaginated table is a different,
worse product than a 3-row one, not the same product with more rows.

**[Grounded] The wizard's step types and Details-step fields are hard-coded to today's automation shape**
(keyword match → one DM, optionally scoped to one post). Adding a genuinely different trigger type later
(e.g., a DM-received trigger instead of a comment-received trigger) means either a second wizard or a
harder branch inside this one — worth knowing now, not a defect now.

**[Judgment] Naming (`Automations`, `Automation`) will likely survive a multi-channel future better than
the schema will.** The *word* is already channel-agnostic — nothing about "automation" implies Instagram
specifically, unlike `instagram_account_id`. This is a case where the UI layer is in better shape for the
future than the layer under it.

---

## Feature Priority Review

**[Judgment]** Ranking today's five sidebar destinations by how core each is to the product's actual job
(turn a comment into a DM), not by how polished each currently is:

1. **Automations** (the list + wizard) — the product's entire reason to exist. Not questionable.
2. **Instagram Accounts** — the prerequisite for #1. Not questionable.
3. **Workflow Builder** (reached from an automation's detail page, not its own nav item) — correctly
   positioned as an advanced layer on top of #1, not a peer destination. This is already the right call,
   confirmed across two prior reviews.
4. **Message Templates** — currently a peer-level nav item for something that's really a *utility* used
   from inside #1's wizard (once the bridge recommended in `FOUNDER_REVIEW.md` exists). Its current
   billing as a top-level destination overstates its importance relative to what it actually does.
5. **Analytics** — currently a peer-level nav item for two charts derived from data #1 already has
   (`enabled` count, `priority` value) plus three controls that don't work. Overstates its current
   substance the most of anything in the sidebar.

The pattern: **the two least-essential nav items (Templates, Analytics) are currently given the same
visual weight as the two most-essential ones (Automations, Instagram Accounts).** Nav position implies
priority whether or not that's intended — a first-time creator scanning the sidebar top-to-bottom
encounters Templates and Analytics before reaching the account-management step every single automation
actually depends on.

---

## Feature Adoption Review

**No usage telemetry exists anywhere in the codebase** — confirmed again on this pass, same finding as
the Conversion Review's funnel gap. There is no event fired when a creator opens Workflow Builder, no
count of Template views vs. Template-created-then-abandoned, no record of whether Analytics is opened
once and never again. Every question this section is supposed to answer — *do creators actually use
Workflow Builder? Do they ignore Analytics?* — **has no honest answer today.** Guessing one (even
hedged) would be exactly the kind of fabricated confidence this project's own standards rule out.

The concrete, actionable version of this finding: **basic feature-usage instrumentation is a
prerequisite for every future strategic decision in this document's category**, not an optional nice-to-
have. Until it exists, "should Analytics be demoted" (below) has to be argued from first principles
(what does the page currently deliver) rather than settled by data (how many people open it).

---

## Platform Thinking / Does This Scale to Multi-Channel

**[Judgment]**, building on the North Star section above. If Sendlo expanded to WhatsApp, Telegram, or
email/SMS:

- **Dashboard** survives conceptually (a cross-account, cross-channel summary is a reasonable evolution
  of what it does today) but its "Recent automations" table would need a channel column it doesn't have
  a field for yet.
- **Automation** (the concept) survives — "keyword triggers an action" is channel-agnostic. The
  *implementation* does not, per the North Star finding above.
- **Workflow steps** partially survive: `SEND_DM` and `WAIT_FOR_MESSAGE` generalize cleanly to any
  conversational channel. `PUBLIC_REPLY` and `HIDE_COMMENT` are Instagram-comment-specific and would need
  to become conditionally available per channel rather than universal, which the current builder-options
  contract (a flat list of step types) doesn't yet model.
- **Instagram Accounts** as a nav item would need to become "Connected Accounts" with a platform
  indicator — a rename plus a new grouping concept, not a one-line change.
- **Settings, Billing** survive almost untouched — neither has any Instagram-specific concept baked in.

This is not a recommendation to build multi-channel support now — there's no evidence in anything
reviewed that this is even a near-term roadmap item, and speculative generalization has its own cost
(the mock/placeholder sprawl this project has already had to clean up once). It's an answer to the
question actually asked: *if* that direction is taken, the schema is the expensive part, the nav/copy
layer is the cheap part.

---

## Competitive Review

**[Judgment, explicitly hedged]** — general category knowledge as of this model's training cutoff, not
independently re-verified against any of these products' current live state, current pricing, or current
feature set. Treat directionally, not as market research.

Sendlo's category — comment-keyword-to-DM automation specifically for Instagram — sits adjacent to two
different kinds of existing tool: broader chat-automation/chatbot builders (ManyChat, Chatfuel, Botpress)
that generally support multiple channels and often a visual flow-builder from the start, and WhatsApp-
Business-API-first platforms (Interakt, AiSensy, Respond.io) built around a different channel's
constraints (template-message approval, business-initiated conversation windows) that don't apply to
Instagram DMs the same way. Kommo and HighLevel are broader CRM/agency platforms where messaging
automation is one feature among many (pipelines, contacts, invoicing), not the product's core job.

Sendlo's likely honest differentiation, based on what's actually been reviewed across all four documents:
a **narrower, more polished single-channel product** — the command palette, the restrained visual
language, and the capability-gated onboarding flow all read as more considered than what chat-automation
tools optimized for multi-channel breadth typically prioritize. Its likely honest gap: those broader
platforms generally already have the two things this review keeps surfacing as open — usage analytics/
reporting with real historical data, and multi-seat/agency account structures. **Neither of these is a
UI gap in Sendlo — both are backend/product decisions already named earlier in this review series**
(Conversion Review's funnel gap, Enterprise Readiness's workspace gap).

The actionable takeaway isn't "copy a competitor's feature list" — it's that Sendlo's realistic
competitive wedge is depth-on-one-channel-done-well, and the two gaps above are exactly the two things
that would need to exist before Sendlo could credibly compete for an agency-sized customer rather than
an individual creator.

---

## Enterprise UX at Agency Scale

**[Grounded, extrapolated]** — walking the actual reviewed screens at 20 clients / 100 Instagram
accounts / 500 automations / 100 workflows instead of the 1 account / 1 automation actually tested:

- **Instagram Accounts grid**: a card grid with no search, filter, or pagination. At 100 accounts this
  is a multi-screen scroll with no way to jump to a specific client's account.
- **Automations table**: same gap — no search by keyword, no filter by account, no pagination. At 500
  rows this table stops being usable within seconds of scrolling.
- **No account grouping/workspace concept**: even if search existed, there's no way to say "show me only
  Client X's accounts and automations" — every account today belongs flatly to one user with no folder,
  tag, or client-grouping layer.
- **Billing is single-subscription-per-account**: an agency managing 20 clients' Sendlo usage under one
  Sendlo account has no per-client cost breakdown — everything rolls into one plan/one invoice.

None of this is a defect in what exists — it's an accurate description of a product built correctly for
its current, real user (one creator, one or a few of their own Instagram accounts) that has not yet been
asked to do agency-scale work. The honest founder-level question is sequencing, not urgency: this doesn't
need solving before the next UI polish pass, but it does need solving before any agency-tier pricing or
sales motion is built on top of the current UI, or the UI will be the first thing that visibly fails that
customer.

---

## Power User Review: 100 Followers vs. 10 Million

**[Judgment]** Walking the reviewed flows for a creator at each scale:

- **100 followers**: every screen reviewed works exactly as designed — low comment volume, one or two
  automations, the current list views never stress their lack of pagination.
  ​
- **10,000 followers**: still fine on the frontend's own terms — the constraint at this tier is more
  likely Instagram's own comment/message rate limits (outside this product's control) than anything in
  the UI.
- **1,000,000 followers**: this is where the same gaps named in the Enterprise UX section reappear from
  a different angle — not multiple *clients*, but potentially dozens of keyword-based automations across
  multiple posts and multiple linked accounts for one high-volume creator's own operation. The
  Automations table's lack of search/filter would start to matter for a single power user at this scale,
  not only for an agency.

The practical takeaway: **the pagination/search gap named twice above (Enterprise UX, here) is the one
finding in this entire document that would eventually affect a single successful individual creator, not
only a multi-client agency** — worth weighting slightly higher for that reason.

---

## Accessibility Review (Real-World, Not WCAG Checklist)

**[Judgment, partially grounded]** — the specific, lived scenarios asked for:

- **One-handed / large-thumb use**: the mobile bottom tab bar (already praised in `PRODUCT_UX_REVIEW.md`)
  is the right foundation. The one counter-example already found: the wizard's Cancel/Continue footer on
  mobile is two compact side-by-side buttons rather than one full-width action — the one place in the
  reviewed flows that asks for a more precise tap than the rest of the product does.
- **Outdoor sunlight / low contrast tolerance**: not tested live under real sunlight (can't be, in this
  review methodology) — from code review, status colors and text pairings reviewed so far never rely on
  a light tint alone (every badge pairs color with text), which is the right defense against
  glare-washed color perception even though it wasn't designed with sunlight specifically in mind.
- **Slow/unreliable internet**: every list screen reviewed has a skeleton loading state, and mutations
  (pause/resume, delete) show pending states — good foundations. Not verified this pass: behavior on an
  actually throttled connection (e.g., does a slow OAuth round-trip ever leave a creator on a blank
  screen with no feedback) — flagged as unverified rather than assumed fine.
- **Older, less technical business owner (not a "power user" in the software sense, just a creator running
  a small business)**: the plain-language passes already done (Test mode, empty-state copy, the
  single-identifier login field) are exactly the right investment for this persona specifically — this
  persona benefits more from calm, unambiguous copy than from any visual polish, and that's where this
  project's effort has actually gone.
- **Color blindness**: not separately tested this pass with a simulator; the "never color alone" pattern
  already confirmed elsewhere is the relevant defense and it already holds everywhere checked.

---

## Speed Review

**[Grounded, qualitative — no instrumentation exists to produce real numbers, see Feature Adoption
Review]**. Without click-tracking or session recordings, this can only be a walk-through count, not a
measured benchmark:

- Fastest real path in the product: login → dashboard → click a table row → automation detail. Two
  clicks, no typing, no waiting beyond normal page loads.
- Slowest real path: automation creation, at 6 total confirm-taps (5 "Continue" + 1 "Publish") across a
  5-step wizard — already named in `PRODUCT_UX_REVIEW.md` as the one flow worth a dedicated
  step-consolidation pass, not newly found here.
- The single highest-leverage speed fix available, consistent with everything above: **wiring real
  usage instrumentation** isn't just a data question, it's the only way to ever replace "walked it once
  and counted clicks" with an actual measured answer to "which screen is slow for real users."

---

## The Review Still Missing: Should Each Feature Exist At All

The hardest, most valuable question, and the one this document treats as primary rather than a closing
aside — because the answer here changes what all four documents' smaller recommendations are even for.

**Automations (list + wizard)** — not in question. This is the product.

**Instagram Accounts** — not in question. Load-bearing prerequisite for the above.

**Workflow Builder** — not in question as a feature; already correctly demoted from a nav item to a
detail-page action, which is the right amount of prominence for an advanced capability.

**Message Templates — genuinely worth questioning as a standalone top-level destination.** Today it's a
page whose entire job is "hold text you'll paste somewhere else by hand." Once the wizard-bridge
recommended in `FOUNDER_REVIEW.md` exists, the honest question becomes: does this need to be its own
sidebar item at all, or should it become a "Saved messages" picker *inside* the wizard's Message step —
the same underlying data (`useMessageTemplates`), a smaller surface, one less thing competing for
attention in the sidebar (see Feature Priority above)? This review's recommendation: **fold it into the
wizard rather than keep it promoted to a peer of Automations** — the removal itself is the UX
improvement, not an addition.

**Analytics — genuinely worth questioning as it exists today.** The page currently delivers two charts
computed from data the Automations list already has (enabled/disabled count, priority ranking) plus
three controls that don't work. It doesn't yet deliver what its name promises (real historical
performance, message-delivery outcomes) because that data doesn't exist in the backend yet. Two honest
paths, not one prescribed answer: **(a)** wire the dead filters and treat this as an intentionally small,
honest "automation composition" view rather than "analytics" — possibly renamed to something more
modest — or **(b)** fold its two real charts into the Dashboard (where "Automations enabled vs. disabled"
is a natural companion to the existing "Recent automations" card) and remove Analytics as a top-level
destination until there's enough real reporting data to justify its own page and its own name. Given this
review's own Feature Priority ranking (Analytics currently overstates its substance the most of anything
in the sidebar), **(b) is the more defensible call** — but it's a product decision, not a unilateral one,
which is why it's framed here as a choice rather than already actioned.

**Billing** — not in question. Directly revenue-load-bearing; already reasonably well-built per the prior
three reviews.

**Settings** — not in question, and already the best example in the product of this exact discipline —
every phantom tab for an unbuilt feature is commented out rather than shown, which is precisely the "does
this need to exist yet" judgment this whole section is asking every other screen to apply.

**The actual biggest available UX improvement found across all four review documents, combined:** not a
spacing fix, not a copy fix — it's that **two of five sidebar items (Templates, Analytics) are currently
promoted to a level of prominence their actual current substance doesn't earn**, while the thing that
would make that promotion legitimate for Analytics (real usage data) doesn't exist yet, and the thing
that would make Templates earn its own page (a template-attachment relationship with automations) hasn't
shipped on the backend either. Simplifying the sidebar down to Automations / Instagram Accounts / Billing
/ Settings — with Templates folded into the wizard and Analytics folded into the Dashboard — would be a
smaller, more honest product than the current five-item version, not a lesser one.

---

## What Would Need to Be True to Revisit This Document

Explicitly, so this doesn't read as a one-time pronouncement:

- If usage telemetry ships and shows real, sustained Analytics or standalone-Templates usage, the fold-in
  recommendations above should be reconsidered against that data rather than this review's first-
  principles reasoning.
- If a real reporting/analytics backend endpoint ships, Analytics earns back its case for a dedicated
  page — the recommendation above is scoped to *today's* thin version of it, not a permanent verdict on
  the feature.
- If multi-channel expansion becomes an actual near-term roadmap item (not speculated here as likely or
  imminent), the North Star schema finding becomes the single highest-priority item in every review this
  project has produced, ahead of every polish item named so far.

**Nothing in this document has been implemented.** Every recommendation above that involves removing or
demoting a nav item is a product decision, not a frontend judgment call to make unilaterally — flagged
here for exactly that reason, the same discipline already applied to the Billing tab-consolidation
question in `UI_UX_AUDIT.md`.
