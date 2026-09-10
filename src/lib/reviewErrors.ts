import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

/**
 * Owner-facing copy for a failed `/review/*` call (plan §15 taxonomy). Never
 * renders a raw provider string. Ownership is server-enforced — a not-owned
 * resource returns 404, so 404 here means "not in your account", not "deleted".
 */
export function reviewErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please check your connection and try again.";
  }
  switch (error.status) {
    case 0:
      return "You appear to be offline. Please try again.";
    case 404:
      return "We couldn't find that in your account. It may have been removed, or it belongs to someone else.";
    case 409:
      return "This changed since you loaded it. Refresh and try again.";
    case 422:
      return error.errors[0]?.message ?? "Some details weren't accepted. Please review the form.";
    case 429:
      return "Too many requests — wait a moment and try again.";
    case 502:
    case 503:
    case 504:
      return "A connected service is temporarily unavailable. Please try again shortly.";
    default:
      if (error.status >= 500) return "The server had a problem. Please try again.";
      return getDisplayMessage(error);
  }
}

/** True when this error should be shown as a "not found in your account" state rather than a banner. */
export function isReviewNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** The `X-Request-ID` for support, when present. */
export function reviewRequestId(error: unknown): string | null {
  return error instanceof ApiError ? error.requestId : null;
}
