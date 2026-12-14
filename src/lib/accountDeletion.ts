import { env } from "@/config/env";
import { ApiError } from "@/services/error";
import type { DeletionRequestView } from "@/types/accountDeletion";

/* Account deletion helpers. Legal wording (summary, timeline, billing, categories) always comes from the backend's
 * `info`; only interface text lives here. */

/** auth-service's hosted status/cancel page (public OTP flow). Status and cancellation continue there after
 * submission, because every session is revoked the moment the request is created. */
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

export function deletionRequestError(error: unknown): string {
  if (!(error instanceof ApiError)) return "That didn't work. Check your connection and try again.";
  if (error.status === 0) return "The request didn't reach Sendlo. Check your connection and try again.";
  if (error.status === 401) return "That password or code isn't right. Check it and try again.";
  if (error.status === 422) return "Enter your password, or a verification code from your email.";
  if (error.status === 429) return "Too many attempts. Wait a few minutes, then try again.";
  if (error.status === 404) return "Account deletion isn't available right now.";
  return "That didn't work. Please try again.";
}
