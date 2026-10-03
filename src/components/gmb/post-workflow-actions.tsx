"use client";

import { useState } from "react";
import { CheckCircle2, CloudUpload, Loader2, Pencil, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { useApproveGmbPost, usePublishGmbPost, useUnpublishGmbPostFromGoogle } from "@/hooks/gmb/useGmbPosts";
import { gmbErrorMessage, gmbLiveActionMessage } from "@/lib/gmbErrors";
import { liveGoogleGuards, postGuards } from "@/lib/gmbPost";
import type { GmbPost } from "@/types/gmb";

/**
 * The Local Post workflow's controls. Which controls EXIST comes from `postGuards` (contract §8/§9); the
 * mutation hooks re-check the same guard and the backend remains the authority.
 *
 *   UPDATE   GENERATED / EDITED → Edit, Approve        APPROVED → Edit, Publish
 *            PUBLISHED → Edit only                     PUBLISH_FAILED → Edit, Retry Publish
 *            PUBLISH_UNKNOWN → Edit ONLY               (no publish, no retry, no force)
 *            UNPUBLISHED → Edit only                   (a new version becomes a NEW Google post)
 *   GMB-12H-1: "Update on Google" / "Unpublish from Google" exist only when the backend's own
 *            `can_update_on_google` / `can_unpublish_from_google` flags say so (never derived here).
 *            Unpublishing always asks for confirmation first.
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
  onUpdateOnGoogle,
}: {
  post: GmbPost;
  editing: boolean;
  onEdit: () => void;
  onUpdateOnGoogle?: () => void;
}) {
  const approve = useApproveGmbPost(post.id);
  const publish = usePublishGmbPost(post.id);
  const unpublish = useUnpublishGmbPostFromGoogle(post.id);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);

  const guards = postGuards(post);
  const live = liveGoogleGuards(post);
  const status = post.workflow_status;
  const busy = approve.isPending || publish.isPending || unpublish.isPending;

  // After a failed publish the detail shows the persisted PUBLISH_FAILED / PUBLISH_UNKNOWN details, so a
  // generic banner would only duplicate them.
  const publishShowsInPanel = status === "PUBLISH_FAILED" || status === "PUBLISH_UNKNOWN";
  const error = approve.error ?? (publishShowsInPanel ? null : publish.error);

  function run(action: () => void) {
    if (busy) return; // double-click / concurrent-action guard
    approve.reset();
    publish.reset();
    unpublish.reset();
    action();
  }

  return (
    <div className="space-y-3">
      {error != null && <ErrorBanner message={gmbErrorMessage(error)} />}
      {unpublish.error != null && <ErrorBanner message={gmbLiveActionMessage(unpublish.error)} />}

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

        {live.canUpdateOnGoogle && onUpdateOnGoogle && !editing && (
          <Button size="sm" disabled={busy} onClick={() => run(onUpdateOnGoogle)}>
            <CloudUpload className="size-3.5" aria-hidden="true" />
            Update on Google
          </Button>
        )}

        {guards.canEdit && !editing && (
          <Button size="sm" variant="outline" disabled={busy} onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit post
          </Button>
        )}

        {live.canUnpublishFromGoogle && !editing && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirmUnpublish(true)}>
            {unpublish.isPending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="size-3.5" aria-hidden="true" />
            )}
            {unpublish.isPending ? "Removing from Google…" : "Unpublish from Google"}
          </Button>
        )}
      </div>

      {publish.isPending && (
        <p role="status" className="text-xs text-muted-foreground">
          Publishing to Google… this can take a few seconds. Please don&apos;t close this page.
        </p>
      )}

      <ConfirmDialog
        open={confirmUnpublish}
        onOpenChange={setConfirmUnpublish}
        title="Remove this post from Google?"
        description="This deletes the post from your Google Business Profile. Customers will no longer see it. This can't be undone — publishing it again later creates a new Google post."
        confirmLabel="Unpublish from Google"
        destructive
        loading={unpublish.isPending}
        onConfirm={() => {
          setConfirmUnpublish(false);
          run(() => unpublish.mutate());
        }}
      />
    </div>
  );
}
