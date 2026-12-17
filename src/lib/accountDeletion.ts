import { env } from "@/config/env";
import { ApiError } from "@/services/error";
import type { DeletionRequestView } from "@/types/accountDeletion";

/* Account deletion helpers. Legal wording (summary, timeline, billing, categories) always comes from the backend's
 * `info`; only interface text lives here. */

/** auth-service's hosted deletion page (public OTP flow, no session): request deletion, check its status, cancel.
 * Status and cancellation continue there after an in-app request, because every session is revoked the moment the
 * request is created. */
export function deletionStatusPageUrl(): string {
  return `${env.authApiUrl}/auth/public/deletion`;
}

/* ------------------------------------------------ in-memory receipt (never persisted, never in a URL) */

export interface DeletionReceipt {
  request: DeletionRequestView;
  /** `Date.now()` when the answer arrived: with `server_time` this ticks a countdown without trusting the device's
   * clock for the deadline itself. */
  receivedAt: number;
}

let receipt: DeletionReceipt | null = null;

export function saveDeletionReceipt(request: DeletionRequestView, receivedAt = Date.now()): void {
  receipt = { request, receivedAt };
}

/** Pure read (safe in a state initializer, which StrictMode may call twice). */
export function readDeletionReceipt(): DeletionReceipt | null {
  return receipt;
}

export function clearDeletionReceipt(): void {
  receipt = null;
}

/** Milliseconds left until `cancel_until` by the SERVER's clock, advanced by the time elapsed since the answer. */
export function cancelWindowRemainingMs(r: DeletionReceipt, now = Date.now()): number {
  const until = Date.parse(r.request.cancel_until);
  const server = Date.parse(r.request.server_time);
  if (Number.isNaN(until) || Number.isNaN(server)) return 0;
  return Math.max(0, until - server - (now - r.receivedAt));
}

export function formatRemaining(ms: number): string {
  if (ms <= 0) return "The cancellation period has ended";
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;
  const parts = days > 0 ? [`${days} day${days === 1 ? "" : "s"}`, `${hours} hour${hours === 1 ? "" : "s"}`]
    : hours > 0 ? [`${hours} hour${hours === 1 ? "" : "s"}`, `${mins} minute${mins === 1 ? "" : "s"}`]
      : [`${mins} minute${mins === 1 ? "" : "s"}`];
  return `${parts.join(", ")} left to cancel`;
}

/* ------------------------------------------------------------------------------------- copy */

export const DELETION_STATUS_LABELS: Record<string, string> = {
  PENDING: "Requested — awaiting review",
  APPROVED: "Approved — deletion starts after your cancellation period",
  DELETING: "Deletion in progress",
  COMPLETED: "Account deleted",
  CANCELLED: "Cancelled",
  REJECTED: "Declined",
};

/** Per-category outcome, never "deleted" unless the backend says so (product decision D6). */
export const DELETION_OUTCOME_LABELS: Record<string, string> = {
  deleted: "Deleted",
  retained: "Kept as a historical record — not accessible to you or to any new account",
  access_revoked: "Access removed",
};

export const DELETION_PROGRESS_LABELS: Record<string, string> = {
  scheduled: "Scheduled",
  pending: "Waiting",
  in_progress: "In progress",
  deleted: "Deleted",
  retained: "Kept as a historical record",
  access_revoked: "Access removed",
  blocked: "On hold",
  failed: "Delayed — our team is on it",
};

/** 404 on `info` = the feature is switched off on this deployment: hide the entry point, show no error. */
export function isDeletionUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** auth-service's own limit on the optional reason (`_MAX_REASON_LENGTH`). The request schema still accepts up to
 * 2000, and the service only checks this AFTER the verification code has been used up — so the screen must stop a
 * longer reason before a code is ever sent or spent. */
export const DELETION_REASON_MAX = 500;

/** The reason's length as the backend counts it: trimmed, in code points (Python `len`). The backend also strips
 * control characters, which can only make its count smaller — never larger — than this one. */
export function deletionReasonLength(reason: string): number {
  return [...reason.trim()].length;
}

export function isDeletionReasonTooLong(reason: string): boolean {
  return deletionReasonLength(reason) > DELETION_REASON_MAX;
}

function errorField(error: ApiError): string | undefined {
  return error.errors.find((e) => e.field)?.field;
}

/** Copy for a failed code request or deletion request, keyed on auth-service's stable codes (OTP service and
 * restriction-enforcement check). Nothing here claims an account was deleted or that anything was changed. */
export function deletionRequestError(error: unknown): string {
  if (!(error instanceof ApiError)) return "That didn't work. Check your connection and try again.";
  if (error.status === 0) return "The request didn't reach Sendlo. Check your connection and try again.";
  switch (error.code) {
    // Refused before the code is checked: nothing was created, the session stays valid, the code is still unused.
    case "TEMPORARILY_UNAVAILABLE":
      return "Sendlo can't accept deletion requests right now. Nothing was changed — your account keeps working as before and your code wasn't used. Try again later.";
    case "OTP_EXPIRED":
      return "That code has expired. Send a new code, then try again.";
    case "OTP_INVALID":
      return "That code isn't right. Check it and try again.";
    case "OTP_ATTEMPTS_EXCEEDED":
      return "Too many incorrect codes. Send a new code, then try again.";
    case "OTP_COOLDOWN":
      return "A code was sent a moment ago. Wait a minute before asking for another.";
    case "OTP_DAILY_LIMIT":
      return "Too many codes have been requested today. Try again tomorrow.";
  }
  if (error.status === 401) return "That code isn't right. Check it and try again.";
  if (error.status === 422) {
    const field = errorField(error);
    if (field === "reason" || field?.endsWith(".reason")) {
      return `Your reason is too long — keep it to ${DELETION_REASON_MAX} characters or fewer. Then send a new code: the one you entered can't be used again.`;
    }
    if (field === "otp_code" || field?.endsWith(".otp_code")) return "Enter the verification code we sent you.";
    return "Something you entered wasn't accepted. Check it and try again.";
  }
  if (error.status === 429) return "Too many attempts. Wait a few minutes, then try again.";
  if (error.status === 404) return "Account deletion isn't available right now.";
  if (error.status === 503) return "Sendlo is temporarily unavailable. Try again in a few minutes.";
  return "That didn't work. Please try again.";
}
