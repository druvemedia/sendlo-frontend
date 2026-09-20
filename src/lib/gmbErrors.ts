import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

/**
 * Owner-facing copy for a failed `/gmb/*` call (contract §16 "Loading / empty / error UX
 * contract" + §3 "Forbidden responses"). Never renders a raw provider/Google payload.
 *
 * Ownership is server-enforced via a plain 404 for every GMB resource — gmb-service does not use
 * 403 for cross-user access (a location/review/reply/post belonging to someone else is
 * indistinguishable from one that doesn't exist). Deliberately no "you don't have permission" copy
 * exists anywhere in this file — do not add one.
 *
 * State-machine-specific interpretation (reply CONFLICT, post PUBLISH_UNKNOWN, etc.) is NOT done
 * here: per contract §16, the frontend must re-GET the resource after a failed publish and branch
 * on the returned `workflow_status`, not on the error message text. That logic belongs in the
 * reply/post workflow hooks added in later checkpoints, not in this generic mapper.
 */
export function gmbErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please check your connection and try again.";
  }
  switch (error.status) {
    case 0:
      return "You appear to be offline. Please try again.";
    case 404:
      return "We couldn't find that. It may have been removed, or it belongs to a different account.";
    case 409:
      return error.message || "This can't be done right now — the request conflicts with the current state.";
    case 422:
      return error.errors[0]?.message ?? "Some details weren't accepted. Please review and try again.";
    case 429:
      // No `Retry-After` is ever sent (contract §17) — never compute a retry delay from the
      // response. A caller may show a fixed client-side cooldown, but must never auto-resend.
      return "Too many requests — please wait a moment and try again.";
    case 502:
    case 503:
    case 504:
      return "Google or a connected service is temporarily unavailable. Please try again shortly.";
    default:
      if (error.status >= 500) return "The server had a problem. Please try again.";
      return getDisplayMessage(error);
  }
}

/** True when this error should be shown as a "not found" state rather than a banner. Per contract
 * §3, this also covers "belongs to another user" — never build a separate permission-denied
 * branch keyed off a GMB error. */
export function isGmbNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** The `X-Request-ID` for support, when present. */
export function gmbRequestId(error: unknown): string | null {
  return error instanceof ApiError ? error.requestId : null;
}
