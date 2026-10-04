import { ApiError } from "@/services/error";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type { GmbPost, GmbPostAutomation, GmbPostAutomationConsent } from "@/types/gmb";

/**
 * GMB-12H-2: recurring-series post auto-approval — presentation and eligibility helpers.
 *
 * Every decision here reads the backend's own response. Nothing consults a deployment flag, and the
 * requested `post_mode` or the mere existence of a consent row is never treated as "automation is on":
 * only `effective_post_mode === "AUTO_SERIES"` is. The backend re-checks everything anyway.
 */

/**
 * The exact wording the owner agrees to, shown verbatim in the grant dialog next to the backend's live
 * `current_post_consent_text_version` (which is what is sent). Reviewed together with that version.
 */
export const GMB_POST_CONSENT_TEXT =
  "I authorize Sendlo to approve posts in the recurring post series I switch to automatic approval for this " +
  "location, without me reviewing each post first. Approved posts are published to my Google Business Profile " +
  "at their scheduled times through the normal schedule. Sendlo only approves a post automatically when it " +
  "passes its automatic checks; anything else waits for my review. I can revoke this at any time, which " +
  "cancels pending automatically approved posts that have not been published yet and returns them for my review.";

/** Automation applies right now — the backend's verdict, nothing else. */
export function isPostAutomationOn(state: Pick<GmbPostAutomation, "effective_post_mode"> | null | undefined): boolean {
  return state?.effective_post_mode === "AUTO_SERIES";
}

/** An unrevoked consent that acknowledges the CURRENT text — the same rule the backend applies before it
 * accepts `approval_mode: "AUTO"` or `post_mode: "AUTO_SERIES"`. Used only to decide which controls to
 * OFFER; a 409 from the backend still wins. */
export function isPostConsentActive(
  state: Pick<GmbPostAutomation, "post_automation_consent" | "current_post_consent_text_version"> | null | undefined,
): boolean {
  const consent: GmbPostAutomationConsent | null | undefined = state?.post_automation_consent;
  return !!consent && consent.revoked_at === null && consent.consent_text_version === state?.current_post_consent_text_version;
}

/** "Auto-approved" applies to the post's CURRENT approval only. */
export function isAutoApproved(post: Pick<GmbPost, "approved_by"> | null | undefined): boolean {
  return post?.approved_by === "AUTOMATION_RULE";
}

/* ------------------------------------------------------------------------------- hold reasons */

export const HOLD_REASON_MESSAGES: Record<string, string> = {
  AUTOMATION_DISABLED: "Automatic approval is turned off, so this post waits for your review.",
  AUTOMATION_NOT_ENABLED: "Automatic approval isn't turned on for this location, so this post waits for your review.",
  CONSENT_UNAVAILABLE: "There's no active consent for automatic approval, so this post waits for your review.",
  CONSENT_REVOKED: "Automatic approval consent was revoked, so this post was returned for your review.",
  SERIES_MANUAL: "This series now requires your approval, so this post was returned for your review.",
  UNVALIDATED_SOURCE: "This post wasn't produced by the checked writing process, so it needs your review.",
  DRAFT_EDITED: "This post was edited, so it needs your review before it can be approved.",
  CONTENT_INVALID: "This post didn't pass the automatic content checks, so it needs your review.",
  PROMPT_INJECTION: "This post contains text that automatic approval never accepts, so it needs your review.",
  CTA_INVALID: "This post's button doesn't match the series settings, so it needs your review.",
  IMAGE_UNAVAILABLE: "This post's image isn't ready, so it needs your review — it is never published without its image automatically.",
  IMAGE_NOT_PUBLISHABLE: "This post's image can't be published, so it needs your review.",
};

export const HOLD_REASON_FALLBACK = "Held for your review because automatic approval was not available.";

/** Human-readable explanation for a hold code; unknown (future) codes get a safe generic sentence. */
export function holdReasonMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return Object.prototype.hasOwnProperty.call(HOLD_REASON_MESSAGES, code) ? HOLD_REASON_MESSAGES[code] : HOLD_REASON_FALLBACK;
}

/* ----------------------------------------------------------------------------------- errors */

/**
 * The post-automation endpoints (and a series save with `approval_mode: "AUTO"`) return message-only
 * 409/404/422 errors — no structured reason exists for them. Known messages map to fixed copy here; a
 * prefix is used so a trailing-punctuation change on the server can't leak raw text, and anything
 * unrecognised falls back to the shared GMB error copy (which never exposes internals).
 */
const POST_AUTOMATION_MESSAGES: ReadonlyArray<[status: number, prefix: string, copy: string]> = [
  [422, "The consent text you acknowledged is out of date", "The consent text was updated. Reload this page and review the current text before agreeing."],
  [409, "Automation is turned off for this location", "Automation is turned off for this location. Turn it on in the review reply settings first."],
  [409, "Post automation consent has already been granted", "Consent is already active for this location. Reload to see the current state."],
  [409, "Grant post automation consent before turning on", "Agree to automatic approval for this location before turning it on."],
  [409, "Grant post automation consent for this location before turning on automatic approval for a series", "Automatic approval needs active consent for this location. Grant it in the location's settings first."],
  [404, "No active post automation consent", "Consent is no longer active for this location. Reload to see the current state."],
];

export function postAutomationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    for (const [status, prefix, copy] of POST_AUTOMATION_MESSAGES) {
      if (error.status === status && error.message.startsWith(prefix)) return copy;
    }
  }
  return gmbErrorMessage(error);
}

/** A series-save 409 caused by missing consent (rather than a version conflict). */
export function isSeriesConsentConflict(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.message.startsWith("Grant post automation consent for this location before turning on automatic approval for a series")
  );
}
