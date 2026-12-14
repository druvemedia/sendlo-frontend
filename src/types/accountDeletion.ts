/* Sendlo V1.1 account deletion (auth-service, docs/frontend-integration/15-account-deletion.md). This deletes the
 * SENDLO USER ACCOUNT — not a Google/Instagram/WhatsApp connection and not a GMB location. */

/** `deleted` | `retained` (kept as a historical/legally required record) | `access_revoked`. */
export type DeletionCategoryOutcome = "deleted" | "retained" | "access_revoked";

export interface DeletionCategory {
  code: string;
  label: string;
  outcome: DeletionCategoryOutcome | string;
  note: string | null;
}

/** The ONLY approved wording (GET /auth/public/deletion-request/info). Never hard-code any of it in the app. */
export interface DeletionInfo {
  summary: string;
  timeline: string[];
  cancellation_window_days?: number;
  review_deadline_days?: number;
  billing: string;
  categories: DeletionCategory[];
  retention_notice: string | null;
  /** null when unset: hide the line. */
  support_contact: string | null;
}

export type DeletionRequestStatus = "PENDING" | "APPROVED" | "DELETING" | "COMPLETED" | "CANCELLED" | "REJECTED";

export type DeletionProgressState =
  | "scheduled"
  | "pending"
  | "in_progress"
  | "deleted"
  | "retained"
  | "access_revoked"
  | "blocked"
  | "failed";

export interface DeletionProgressItem {
  code: string;
  label: string;
  state: DeletionProgressState | string;
  note?: string | null;
}

export interface DeletionRequestView {
  id: string;
  status: DeletionRequestStatus | string;
  channel: string;
  requested_at: string;
  cancel_until: string;
  deadline_at: string;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason_code: string | null;
  cancelled_at: string | null;
  deletion_started_at: string | null;
  completed_at: string | null;
  /** Decides whether Cancel is offered — never computed from the device clock. */
  can_cancel: boolean;
  /** The database clock at read time: countdowns are `cancel_until - server_time`. */
  server_time: string;
  /** Empty for CANCELLED / REJECTED. */
  progress: DeletionProgressItem[];
}

/** Exactly one of `password` / `otp_code` re-verifies the owner. */
export interface InAppDeletionInput {
  password?: string;
  otp_code?: string;
  reason?: string;
}
