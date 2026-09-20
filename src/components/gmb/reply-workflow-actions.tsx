"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Pencil, RefreshCw, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import {
  useApproveGmbReply,
  useGenerateGmbReply,
  usePublishGmbReply,
  useRegenerateGmbReply,
} from "@/hooks/gmb/useGmbReply";
import { replyErrorMessage, replyGuards } from "@/lib/gmbReply";
import type { GmbReply, GmbReplyResponseStatus } from "@/types/gmb";

/**
 * The reply workflow's buttons. Which buttons EXIST comes from `replyGuards` (the §7 state machine);
 * the mutation hooks re-check the same guard, and the backend is still the authority.
 *
 *   no draft          → Generate
 *   GENERATED/EDITED  → Edit, Approve, Regenerate
 *   APPROVED          → Publish, Edit
 *   PUBLISHED         → Edit only
 *   PUBLISH_FAILED    → Retry Publish, Edit
 *   CONFLICT          → Edit only  (there is deliberately no publish, retry or force-publish control)
 *
 * Exactly one action runs at a time; every button is disabled while any of them is in flight, and
 * nothing is ever retried automatically.
 */
export function ReplyWorkflowActions({
  reviewId,
  responseStatus,
  reply,
  editing,
  onEdit,
}: {
  reviewId: string;
  responseStatus: GmbReplyResponseStatus;
  reply: GmbReply | null;
  editing: boolean;
  onEdit: () => void;
}) {
  const generate = useGenerateGmbReply(reviewId);
  const regenerate = useRegenerateGmbReply(reviewId);
  const approve = useApproveGmbReply(reviewId);
  const publish = usePublishGmbReply(reviewId);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);

  const guards = replyGuards(reply);
  const status = reply?.workflow_status ?? null;
  const busy = generate.isPending || regenerate.isPending || approve.isPending || publish.isPending;

  function resetErrors() {
    generate.reset();
    regenerate.reset();
    approve.reset();
    publish.reset();
  }

  // After a failed publish the panel shows the persisted PUBLISH_FAILED / CONFLICT details, so the
  // generic error banner would only duplicate (and blur) that.
  const publishShowsInPanel = status === "PUBLISH_FAILED" || status === "CONFLICT";
  const error = generate.error ?? regenerate.error ?? approve.error ?? (publishShowsInPanel ? null : publish.error);

  function run(action: () => void) {
    if (busy) return; // double-click / concurrent-action guard
    resetErrors();
    action();
  }

  return (
    <div className="space-y-3">
      {error != null && <ErrorBanner message={replyErrorMessage(error)} />}

      <div className="flex flex-wrap items-center gap-2">
        {guards.canGenerate && (
          <Button size="sm" disabled={busy} onClick={() => run(() => generate.mutate())}>
            {generate.isPending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="size-3.5" aria-hidden="true" />
            )}
            {generate.isPending
              ? "Generating…"
              : responseStatus === "failed"
                ? "Try generating again"
                : "Generate AI reply"}
          </Button>
        )}

        {guards.canApprove && (
          <Button size="sm" disabled={busy} onClick={() => run(() => approve.mutate())}>
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {approve.isPending ? "Approving…" : "Approve reply"}
          </Button>
        )}

        {guards.canPublish && (
          <Button size="sm" disabled={busy} onClick={() => run(() => publish.mutate())}>
            {publish.isPending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-3.5" aria-hidden="true" />
            )}
            {publish.isPending ? "Publishing…" : guards.publishLabel}
          </Button>
        )}

        {guards.canEdit && !editing && (
          <Button size="sm" variant="outline" disabled={busy} onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit reply
          </Button>
        )}

        {guards.canRegenerate && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => (status === "EDITED" ? setConfirmRegenerate(true) : run(() => regenerate.mutate()))}
          >
            <RefreshCw className={regenerate.isPending ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
            {regenerate.isPending ? "Regenerating…" : "Regenerate"}
          </Button>
        )}
      </div>

      {publish.isPending && (
        <p role="status" className="text-xs text-muted-foreground">
          Publishing to Google… this can take a few seconds. Please don&apos;t close this page.
        </p>
      )}

      <ConfirmDialog
        open={confirmRegenerate}
        onOpenChange={setConfirmRegenerate}
        title="Replace your edited draft?"
        description="Regenerating asks the AI for a new draft and replaces the text you edited."
        confirmLabel="Regenerate"
        loading={regenerate.isPending}
        onConfirm={() => {
          setConfirmRegenerate(false);
          run(() => regenerate.mutate());
        }}
      />
    </div>
  );
}
