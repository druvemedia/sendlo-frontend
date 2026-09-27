import type { GmbAutomationConsent, GmbReplyMode } from "@/types/gmb";

/**
 * GMB-9I: there is deliberately NO hand-synced consent-text-version literal in this file (or
 * anywhere else in the frontend) any more. GMB-9G's `GMB_CONSENT_TEXT_VERSION` constant existed only
 * because the backend had no way to say what the current required value was; GMB-9H closed that gap
 * by adding `AutomationSettingsResponse.current_consent_text_version` — always present on
 * `GET/PUT /gmb/locations/{id}/automation` and both consent endpoints' responses, read from the exact
 * same backend constant the grant endpoint validates against. A grant MUST read and submit
 * `settings.current_consent_text_version` from the freshest automation-settings response in hand
 * (see `automation-status.tsx`) — never a frontend literal, and never
 * `settings.automation_consent.consent_text_version` (that field is a FROZEN record of whatever
 * version a PAST grant acknowledged, not the current requirement — see `GmbAutomationConsent
 * .consent_text_version`'s own docstring in `src/types/gmb.ts`). There is no legitimate reason for a
 * fallback here: every response that can ever originate a grant dialog already carries the live
 * value, so a stale/older-server fallback would only ever hide a genuine contract mismatch.
 */

/**
 * The exact wording the owner is agreeing to when they grant automation consent — shown verbatim in
 * the grant dialog. Kept as one place so the UI text and `GMB_CONSENT_TEXT_VERSION` are reviewed
 * together whenever either changes.
 */
export const GMB_CONSENT_TEXT =
  "I authorize Sendlo to automatically generate and publish replies to 4–5 star Google reviews for " +
  "this location, using AI, without reviewing each reply before it is posted. Reviews rated 1–3 " +
  "stars are never published automatically — Sendlo will only prepare a suggested reply for me to " +
  "review. I can revoke this at any time, which stops all automatic publishing immediately.";

export const GMB_REPLY_MODES: readonly GmbReplyMode[] = ["DISABLED", "APPROVAL_REQUIRED", "AUTO_4_5"];

interface ReplyModeCopy {
  label: string;
  summary: string;
}

const REPLY_MODE_COPY: Record<GmbReplyMode, ReplyModeCopy> = {
  DISABLED: {
    label: "Automation off",
    summary: "Sendlo does not draft or publish replies automatically for this location.",
  },
  APPROVAL_REQUIRED: {
    label: "Suggestions only",
    summary:
      "Sendlo's AI can prepare a suggested reply for you to review, but nothing is ever published without you approving it.",
  },
  AUTO_4_5: {
    // Deliberately distinct wording from the component's own "Automation is ON for this location"
    // active-state badge (see `AutomationStatus`) — `reply_mode === "AUTO_4_5"` alone is never
    // sufficient for automation to actually be active (an active consent is also required, see
    // `isAutomationActive`), so this label must never claim it's already on.
    label: "Automatic replies mode (requires consent)",
    summary: "4–5★ reviews can receive automatic replies.",
  },
};

export function replyModeLabel(mode: GmbReplyMode | null | undefined): string {
  if (!mode || !Object.prototype.hasOwnProperty.call(REPLY_MODE_COPY, mode)) return "Unknown";
  return REPLY_MODE_COPY[mode].label;
}

export function replyModeSummary(mode: GmbReplyMode | null | undefined): string {
  if (!mode || !Object.prototype.hasOwnProperty.call(REPLY_MODE_COPY, mode)) {
    return "This location's automation mode isn't recognised — reload the page.";
  }
  return REPLY_MODE_COPY[mode].summary;
}

/**
 * `reply_mode === "AUTO_4_5"` alone is never sufficient authorization (see `GmbReplyMode`'s own
 * docstring) — this also requires an ACTIVE (unrevoked) consent record, exactly mirroring the
 * backend's own `GmbReplyAutomationConsent.is_active` rule (revoked-ness only; `effective_from` is
 * always in the past by the time a grant response reaches this client, so it is not re-checked here
 * — the backend remains the sole authority on that).
 */
export function isAutomationActive(
  replyMode: GmbReplyMode | null | undefined,
  consent: GmbAutomationConsent | null | undefined,
): boolean {
  return replyMode === "AUTO_4_5" && consent != null && consent.revoked_at == null;
}
