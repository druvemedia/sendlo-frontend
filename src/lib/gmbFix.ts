import { ApiError } from "@/services/error";
import type { GmbAuditFix } from "@/types/gmb";

/* GMB-AUTOFIX-P2: copy and client-side hints for business-description fixes. The backend's validator is the
 * authority (it runs again on approval and right before Google is called); these checks only give live feedback
 * while typing and never block what the server would accept. */

export const DESCRIPTION_MAX = 750;

const URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|in|net|org|co|io|biz|info)\b/i;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/;
const PHONE_RE = /(?<!\d)(\+?\d[\d\s().-]{7,}\d)(?!\d)/;
const HTML_RE = /<\s*\/?\s*[a-z][^>]*>/i;

export interface LiveIssue {
  code: string;
  message: string;
}

export function liveDescriptionIssues(text: string): LiveIssue[] {
  const t = text.trim();
  const out: LiveIssue[] = [];
  if (!t) return [{ code: "empty", message: "Write a description." }];
  if (t.length > DESCRIPTION_MAX) out.push({ code: "too_long", message: `Keep it to ${DESCRIPTION_MAX} characters or fewer.` });
  if (URL_RE.test(t)) out.push({ code: "contains_url", message: "Remove links and web addresses." });
  if (EMAIL_RE.test(t)) out.push({ code: "contains_email", message: "Remove email addresses." });
  if (PHONE_RE.test(t)) out.push({ code: "contains_phone", message: "Remove phone numbers." });
  if (HTML_RE.test(t)) out.push({ code: "contains_html", message: "Remove HTML or markup." });
  return out;
}

/** Where a fix is in its life, in words that never imply it is live before Google confirms it. */
export const FIX_STATUS_LABELS: Record<string, string> = {
  GENERATING: "Drafting…",
  PROPOSED: "Proposed — not published",
  APPROVED: "Approved — queued to send to Google",
  EXECUTING: "Sending to Google…",
  UNKNOWN: "Checking whether Google received it…",
  ACCEPTED_PENDING_GOOGLE: "Sent — waiting for Google's review",
  APPLIED: "Live on Google",
  STALE: "Your description changed on Google",
  FAILED: "Not published",
  REJECTED: "Rejected by you",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  SUPERSEDED: "Replaced by a newer draft",
  REVERTED_BY_GOOGLE: "Google didn't keep this change",
};

const FAILURE_MESSAGES: Record<string, string> = {
  google_auth_failed: "Google rejected Sendlo's access to your account. Reconnect Google, then try again.",
  google_rejected: "Google rejected this description. Edit it or write a new one.",
  permission_denied: "Google didn't allow this change for your profile.",
  location_unavailable: "This location is no longer available on Google.",
  LOCATION_CONTENT_EXPIRED: "This location's Google data has expired. Open your locations again to refresh it.",
  account_disconnected: "Your Google account is disconnected. Reconnect it, then try again.",
  account_deleted: "This account was deleted.",
  account_restricted: "This account is restricted, so changes to Google can't be made.",
  profile_not_verified: "Google only accepts changes for verified profiles.",
  attempts_exhausted: "Google couldn't be reached after several tries. You can try again.",
  rate_limited: "Google is limiting requests right now. You can try again later.",
  validation_failed: "The draft didn't meet the description rules, so nothing was published.",
  consent_invalid: "The approval couldn't be confirmed, so nothing was published. Review and approve again.",
  pending_review_timeout: "Google didn't finish reviewing this change. Check your profile on Google.",
  generation_interrupted: "Drafting was interrupted. Try again.",
  ai_disabled: "AI drafts are unavailable right now. You can write the description yourself.",
};

export function fixFailureMessage(code: string | null | undefined): string {
  if (!code) return "Nothing was published.";
  if (code.startsWith("provider_error") || code === "no_usable_provider" || code === "provider_config_unavailable"
      || code === "ai_unexpected_error") {
    return "The AI draft couldn't be created. You can try again or write the description yourself.";
  }
  return FAILURE_MESSAGES[code] ?? "Nothing was published.";
}

/** True for the backend's reconnect-required condition (dead Google grant) — on a request or a finished fix. */
export function isGoogleAuthFailure(error: unknown, fix?: GmbAuditFix | null): boolean {
  if (fix?.execution.failure_code === "google_auth_failed") return true;
  if (!(error instanceof ApiError)) return false;
  return error.errors.some((e) => e?.code === "GOOGLE_AUTH_FAILED" || e?.reason === "GOOGLE_AUTH_FAILED");
}

const REQUEST_ERRORS: Record<string, string> = {
  PLAN_REQUIRED: "AI fixes are available on paid plans.",
  ENTITLEMENT_UNAVAILABLE: "We couldn't confirm your plan right now. Please try again shortly.",
  PROPOSAL_LIMIT_REACHED: "This location has used all its AI drafts for this month.",
  FIX_DISABLED: "Fixing your Google profile from Sendlo isn't switched on.",
  FIX_ALREADY_ACTIVE: "A fix for this item is already in progress.",
  VERSION_CONFLICT: "This draft changed elsewhere. It has been refreshed — review it again.",
  VALUE_CHANGED: "The text changed since you reviewed it. Review it again before approving.",
  PROPOSAL_EXPIRED: "This draft has expired. Create a new one.",
  CONSENT_REQUIRED: "Confirm that Sendlo may publish this exact text.",
  ACCOUNT_RESTRICTED: "This account is restricted, so changes to Google can't be made.",
  ACCOUNT_DISCONNECTED: "Your Google account is disconnected. Reconnect it, then try again.",
  PROFILE_NOT_VERIFIED: "Google only accepts changes for verified profiles.",
  LOCATION_CONTENT_EXPIRED: "This location's Google data has expired. Open your locations again to refresh it.",
  AI_UNAVAILABLE: "AI drafts are unavailable right now. You can write the description yourself.",
  NOT_RETRYABLE: "This fix can't be retried.",
  FIX_ALREADY_EXECUTING: "This fix may already be on its way to Google, so it can't be cancelled.",
  GOOGLE_AUTH_FAILED: "Google rejected Sendlo's access to your account. Reconnect Google, then try again.",
  FACTS_UNAVAILABLE: "We couldn't read your profile from Google to check the text. Nothing was changed — try again shortly.",
};

export function fixRequestError(error: unknown): string {
  if (!(error instanceof ApiError)) return "That didn't work. Check your connection and try again.";
  const code = error.code;
  if (code && code in REQUEST_ERRORS) {
    if (code === "PROPOSAL_LIMIT_REACHED") {
      const resets = error.errors[0]?.resets_at;
      return resets ? `${REQUEST_ERRORS[code]} It resets on ${formatUtcDate(String(resets))}.` : REQUEST_ERRORS[code];
    }
    return REQUEST_ERRORS[code];
  }
  if (error.status === 422) return error.errors.map((e) => e.message).filter(Boolean).join(" ") || "Check the text and try again.";
  if (error.status === 404) return "This fix isn't available any more.";
  return "That didn't work. Please try again.";
}

export function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The newest DESCRIPTION fix for an action, from a location's newest-first history. The history is kind-aware on the
 * backend (GMB-AUTOFIX P3): a `SERVICE_ITEMS` fix has `values: null`, a different `execution` shape and its own
 * approval route, so it is never picked up by the description panel. */
export function latestFixFor(fixes: GmbAuditFix[] | undefined, actionId: string): GmbAuditFix | null {
  return (fixes ?? []).find((f) => f.action_id === actionId && isDescriptionFix(f)) ?? null;
}

export function isDescriptionFix(fix: Pick<GmbAuditFix, "fix_kind">): boolean {
  return fix.fix_kind === "DESCRIPTION";
}

/** A fix that no longer occupies the item: the owner may start a new one. */
export function canStartNewFix(fix: GmbAuditFix | null): boolean {
  if (!fix) return true;
  return ["REJECTED", "CANCELLED", "EXPIRED", "SUPERSEDED", "REVERTED_BY_GOOGLE"].includes(fix.status)
    || (fix.status === "FAILED" && !fix.allowed.retry && !fix.allowed.regenerate);
}

/** Audit M1: the exact proposal an owner's consent refers to — which fix, which version, which text. Consent given
 * for one identity never carries over to another (a regenerated, replaced or edited proposal). */
export function proposalIdentity(fix: GmbAuditFix): string {
  return `${fix.id}:${fix.version}:${fix.proposed_value_hash ?? ""}`;
}
