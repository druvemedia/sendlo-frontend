"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { ReplyEditor } from "@/components/gmb/reply-editor";
import { ReplyWorkflowActions } from "@/components/gmb/reply-workflow-actions";
import { ReplyOriginBadge, WorkflowStatusBadge } from "@/components/gmb/workflow-status-badge";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbReplyStatus } from "@/hooks/gmb/useGmbReply";
import { isGmbNotFound } from "@/lib/gmbErrors";
import { googleReplyStateLabel, holdReasonLabel, replyGuards } from "@/lib/gmbReply";
import type { GmbReply, GmbReview } from "@/types/gmb";

const EDIT_RESETS_APPROVAL = "Saving an edit returns this reply to “Edited” — you'll need to approve it again before it can be published.";

const FROZEN_TITLES: Record<string, string | undefined> = {
  APPROVED: "Approved text (what will be published)",
  PUBLISHED: "Published text",
  PUBLISH_FAILED: "Approved text (publish failed)",
  CONFLICT: "Your approved draft",
};

/** GMB-9H/9I: workflow states whose own block ALREADY explains the hold (PUBLISH_FAILED's
 * `publish_error`, CONFLICT's Google-reply block) — showing `hold_reason` again there would be a
 * second, redundant explanation of the exact same fact. Shown only for the states where automation
 * held an attempt WITHOUT changing `workflow_status` at all (the attempt is left exactly as it was —
 * see the backend's own `_hold_automated_attempt` docstring), which would otherwise be entirely
 * invisible to the owner. */
const HOLD_REASON_SHOWN_FOR = new Set(["GENERATED", "EDITED", "APPROVED"]);

function Block({ title, children, tone }: { title: string; children: React.ReactNode; tone?: "warning" | "destructive" }) {
  const border = tone === "warning" ? "border-warning/50 bg-warning/10" : tone === "destructive" ? "border-destructive/30 bg-destructive/5" : "border-border bg-card";
  return (
    <div className={`rounded-xl border p-3 ${border}`}>
      <p className="text-xs font-semibold">{title}</p>
      <div className="mt-1.5 text-sm">{children}</div>
    </div>
  );
}

/**
 * The reply workflow for ONE opened review. Its reply is loaded lazily here (the reviews list carries
 * none), and the server's `workflow_status` — not the response's `status: "ready"` — drives everything.
 */
export function ReplyWorkflowPanel({ review, onUnavailable }: { review: GmbReview; onUnavailable?: () => void }) {
  const query = useGmbReplyStatus(review.id);
  const [editing, setEditing] = useState(false);
  // A 404 on the reply means the review itself has expired (hard-deleted) or isn't the owner's.
  const unavailable = isGmbNotFound(query.error);

  useEffect(() => {
    if (unavailable) onUnavailable?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unavailable]);

  if (query.isPending) return <GmbLoading rows={2} label="Loading reply" />;
  if (unavailable) {
    return (
      <p role="status" className="rounded-2xl border border-dashed border-border p-4 text-sm">
        This review is no longer available.
      </p>
    );
  }
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  const { status: responseStatus, reply } = query.data;
  const workflow = reply?.workflow_status ?? null;
  const guards = replyGuards(reply);

  return (
    <section aria-labelledby={`gmb-reply-${review.id}`} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Sendlo generated response
          </p>
          <h3 id={`gmb-reply-${review.id}`} className="text-[13px] font-semibold">
            Your reply
          </h3>
        </div>
        {reply && (
          <span className="flex items-center gap-1.5">
            <ReplyOriginBadge origin={reply.origin} />
            <WorkflowStatusBadge status={workflow} />
          </span>
        )}
      </div>

      {responseStatus === "none" && (
        <p className="text-sm text-muted-foreground">
          No reply drafted yet. Generate an AI draft to review, edit and approve — nothing is sent to Google until you
          publish it.
        </p>
      )}
      {responseStatus === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          We couldn&apos;t prepare a reply draft. You can try again.
        </p>
      )}

      {reply && <ReplyBody review={review} reply={reply} editing={editing} onEditDone={() => setEditing(false)} onCancelEdit={() => setEditing(false)} />}

      {reply && workflow && !guards.canEdit && !guards.canApprove && !guards.canPublish && (
        <p className="text-xs text-muted-foreground">No actions are available for this status.</p>
      )}
      {reply && !workflow && (
        <div className="space-y-2">
          <p role="status" className="text-xs text-muted-foreground">
            This reply&apos;s status isn&apos;t available right now.
          </p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Reload reply
          </Button>
        </div>
      )}

      <ReplyWorkflowActions
        reviewId={review.id}
        responseStatus={responseStatus}
        reply={reply}
        editing={editing}
        onEdit={() => setEditing(true)}
      />
    </section>
  );
}

function ReplyBody({
  review,
  reply,
  editing,
  onEditDone,
  onCancelEdit,
}: {
  review: GmbReview;
  reply: GmbReply;
  editing: boolean;
  onEditDone: () => void;
  onCancelEdit: () => void;
}) {
  const status = reply.workflow_status;
  const draft = reply.reply_text ?? "";
  const frozenTitle =
    status && Object.prototype.hasOwnProperty.call(FROZEN_TITLES, status) ? FROZEN_TITLES[status] : undefined;
  const approvedAt = formatDateTime(reply.approved_at);
  const publishedAt = formatDateTime(reply.published_at);

  return (
    <div className="space-y-3">
      {status === "GENERATED" && (
        <p role="status" className="text-xs text-muted-foreground">
          AI draft — review it, edit if you like, then approve.
        </p>
      )}
      {status === "EDITED" && (
        <p role="status" className="text-xs text-muted-foreground">
          Edited by you — approve it to freeze this text for publishing.
        </p>
      )}
      {status === "APPROVED" && (
        <p role="status" className="text-sm font-medium">
          Approved — Ready to publish{approvedAt ? <span className="font-normal text-muted-foreground"> · {approvedAt}</span> : null}
        </p>
      )}
      {status === "PUBLISHED" && (
        <p role="status" className="text-sm font-medium">
          Published to Google{publishedAt ? <span className="font-normal text-muted-foreground"> · {publishedAt}</span> : null}
        </p>
      )}
      {(status === "APPROVED" || status === "PUBLISHED") && reply.approved_by && (
        <p className="text-[11px] text-muted-foreground">
          {reply.approved_by === "AUTOMATION_RULE" ? "Approved automatically by Sendlo's automation" : "Approved by you"}
        </p>
      )}
      {status === "PUBLISHED" && reply.published_text && reply.published_text !== reply.approved_text && (
        <p className="text-xs text-muted-foreground">
          You&apos;ve approved a newer edit that hasn&apos;t been published yet — publish again to replace what&apos;s live.
        </p>
      )}

      {/* GMB-9H/9I: automation can hold an attempt exactly as-is (no workflow_status change at all —
          see `HOLD_REASON_SHOWN_FOR`'s own comment) while waiting on the owner. Workflow status stays
          authoritative for what actions are available (`replyGuards` never reads `hold_reason`); this
          is purely an explanation, never an override, and never shown for a null hold_reason. */}
      {status && HOLD_REASON_SHOWN_FOR.has(status) && reply.hold_reason && (
        <Block title="Sendlo's automation couldn't publish this automatically">
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>{holdReasonLabel(reply.hold_reason)}</span>
          </p>
        </Block>
      )}

      {status === "PUBLISH_FAILED" && (
        <Block title="Publishing failed" tone="destructive">
          <p role="alert">{reply.publish_error ?? "Google did not confirm the reply as successfully published."}</p>
          <p className="mt-1 text-xs text-muted-foreground">You can retry publishing, or edit the reply first.</p>
        </Block>
      )}

      {status === "CONFLICT" && (
        <Block title="Google already has a different reply for this review" tone="warning">
          <p role="alert">
            Sendlo won&apos;t overwrite it. To publish your draft anyway, edit it, approve it again, then publish.
            Nothing happens automatically.
          </p>
          <div className="mt-2 rounded-lg border border-border bg-background p-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <AlertTriangle className="size-3" aria-hidden="true" /> Google&apos;s current reply
              {googleReplyStateLabel(review.google_reply_state) && <span>· {googleReplyStateLabel(review.google_reply_state)}</span>}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">
              {review.google_reply_comment ?? "Google's reply isn't available to show right now — reload the review."}
            </p>
          </div>
          {reply.publish_error && <p className="mt-2 text-xs text-foreground">{reply.publish_error}</p>}
        </Block>
      )}

      {editing ? (
        <ReplyEditor
          reviewId={review.id}
          initialText={draft}
          notice={status && status !== "GENERATED" && status !== "EDITED" ? EDIT_RESETS_APPROVAL : undefined}
          onDone={onEditDone}
          onCancel={onCancelEdit}
        />
      ) : frozenTitle ? (
        // Once approved the frozen snapshot is what would be (or was) published — show exactly that,
        // never the live draft field.
        <Block title={frozenTitle}>
          <p className="whitespace-pre-wrap">{reply.approved_text ?? draft}</p>
        </Block>
      ) : (
        <Block title="Draft">
          <p className="whitespace-pre-wrap">{draft || <span className="text-muted-foreground">No text.</span>}</p>
        </Block>
      )}
    </div>
  );
}
