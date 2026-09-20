import { ApiError } from "@/services/error";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type { GmbReply, GmbReplyWorkflowStatus } from "@/types/gmb";

/**
 * The reply workflow's allowed actions per `workflow_status` (contract §7):
 *
 *   GENERATED / EDITED → edit, approve, regenerate      (publish unavailable)
 *   APPROVED           → publish, edit (→ EDITED)       (regenerate blocked)
 *   PUBLISHED          → edit (starts a new round)      (no publish, no regenerate)
 *   PUBLISH_FAILED     → retry publish, edit            (regenerate blocked)
 *   CONFLICT           → edit ONLY; then re-approve → publish. No publish, no retry, no force.
 *
 * Used both to decide which buttons exist and, again, inside the mutation hooks — the UI must not
 * rely on hidden buttons alone. The backend stays authoritative (it answers 409 for a blocked action).
 * A null or unrecognised status permits nothing rather than guessing.
 */
export interface ReplyGuards {
  canGenerate: boolean;
  canRegenerate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canPublish: boolean;
  /** "Retry Publish" only after a definitive failure; otherwise "Publish to Google". */
  publishLabel: string;
}

const NONE: ReplyGuards = {
  canGenerate: false,
  canRegenerate: false,
  canEdit: false,
  canApprove: false,
  canPublish: false,
  publishLabel: "Publish to Google",
};

const BY_STATUS: Record<GmbReplyWorkflowStatus, Partial<ReplyGuards>> = {
  GENERATED: { canRegenerate: true, canEdit: true, canApprove: true },
  EDITED: { canRegenerate: true, canEdit: true, canApprove: true },
  APPROVED: { canEdit: true, canPublish: true },
  PUBLISHED: { canEdit: true },
  PUBLISH_FAILED: { canEdit: true, canPublish: true, publishLabel: "Retry Publish" },
  CONFLICT: { canEdit: true },
};

export function replyGuards(reply: Pick<GmbReply, "workflow_status"> | null | undefined): ReplyGuards {
  if (!reply) return { ...NONE, canGenerate: true }; // no draft yet: the only move is to generate one
  const status = reply.workflow_status;
  if (!status || !Object.prototype.hasOwnProperty.call(BY_STATUS, status)) return NONE;
  return { ...NONE, ...BY_STATUS[status] };
}

/** Thrown by a mutation hook when the cached state says the action isn't allowed — no request is sent.
 * It is an `ApiError(409)` so the shared error copy shows its message as a normal "blocked" notice. */
export class GmbActionBlockedError extends ApiError {
  constructor(message: string) {
    super(409, message, [{ code: "CONFLICT", message }], null);
  }
}

export const BLOCKED_MESSAGES = {
  regenerate:
    "This reply can't be regenerated in its current state. Edit it explicitly before requesting a new AI draft.",
  edit: "This reply can't be edited right now. Reload it and try again.",
  approve: "This reply can't be approved in its current state.",
  publish: "This reply can't be published in its current state.",
} as const;

/** The reply-generation attempt cap is a 429 distinct from the per-minute limit (contract §7/§16). */
export function replyErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429 && /maximum number of generation attempts/i.test(error.message)) {
    return "You've reached the maximum number of AI attempts for this review.";
  }
  return gmbErrorMessage(error);
}

/** Google's `google_reply_state` is an open enum — known labels, raw fallback, never a closed switch. */
const GOOGLE_REPLY_STATE_LABELS: Record<string, string> = {
  PENDING: "Pending review by Google",
  APPROVED: "Approved by Google",
  REJECTED: "Rejected by Google",
};

export function googleReplyStateLabel(state: string | null | undefined): string | null {
  if (!state) return null;
  return Object.prototype.hasOwnProperty.call(GOOGLE_REPLY_STATE_LABELS, state) ? GOOGLE_REPLY_STATE_LABELS[state] : state;
}
