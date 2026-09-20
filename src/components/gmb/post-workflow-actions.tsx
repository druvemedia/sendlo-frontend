"use client";

import { CheckCircle2, Loader2, Pencil, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { useApproveGmbPost, usePublishGmbPost } from "@/hooks/gmb/useGmbPosts";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { postGuards } from "@/lib/gmbPost";
import type { GmbPost } from "@/types/gmb";

/**
 * The Local Post workflow's controls. Which controls EXIST comes from `postGuards` (contract §8/§9); the
 * mutation hooks re-check the same guard and the backend remains the authority.
 *
 *   UPDATE   GENERATED / EDITED → Edit, Approve        APPROVED → Edit, Publish
 *            PUBLISHED → Edit only                     PUBLISH_FAILED → Edit, Retry Publish
 *            PUBLISH_UNKNOWN → Edit ONLY               (no publish, no retry, no force)
 *   OFFER / EVENT   Edit / Approve where the state permits — and NO publish or Retry Publish element in
 *            any state (they are omitted from the tree, not disabled).
 *
 * Exactly one action runs at a time; every control is disabled while any is in flight; nothing is retried
 * automatically. Kept separate from the reply actions because the two workflows genuinely differ
 * (PUBLISH_UNKNOWN, OFFER/EVENT suppression, no regenerate).
 */
export function PostWorkflowActions({
  post,
  editing,
  onEdit,
}: {
  post: GmbPost;
  editing: boolean;
  onEdit: () => void;
}) {
  const approve = useApproveGmbPost(post.id);
  const publish = usePublishGmbPost(post.id);

  const guards = postGuards(post);
  const status = post.workflow_status;
  const busy = approve.isPending || publish.isPending;

  // After a failed publish the detail shows the persisted PUBLISH_FAILED / PUBLISH_UNKNOWN details, so a
  // generic banner would only duplicate them.
  const publishShowsInPanel = status === "PUBLISH_FAILED" || status === "PUBLISH_UNKNOWN";
  const error = approve.error ?? (publishShowsInPanel ? null : publish.error);

  function run(action: () => void) {
    if (busy) return; // double-click / concurrent-action guard
    approve.reset();
    publish.reset();
    action();
  }

  return (
    <div className="space-y-3">
      {error != null && <ErrorBanner message={gmbErrorMessage(error)} />}

      <div className="flex flex-wrap items-center gap-2">
        {guards.canApprove && (
          <Button size="sm" disabled={busy} onClick={() => run(() => approve.mutate())}>
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {approve.isPending ? "Approving…" : "Approve post"}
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
            Edit post
          </Button>
        )}
      </div>

      {publish.isPending && (
        <p role="status" className="text-xs text-muted-foreground">
          Publishing to Google… this can take a few seconds. Please don&apos;t close this page.
        </p>
      )}
    </div>
  );
}
