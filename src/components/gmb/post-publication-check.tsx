"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { formatDateTime } from "@/components/gmb/format";
import { useMarkPostNotPublished, type useVerifyPostPublication } from "@/hooks/gmb/useGmbPosts";
import { gmbLiveActionMessage } from "@/lib/gmbErrors";
import type { GmbPost, GmbPublicationCheckOutcome } from "@/types/gmb";

export const PUBLICATION_CHECK_MESSAGES: Record<GmbPublicationCheckOutcome, string> = {
  FOUND_LINKED: "Found on Google — this post is now marked as published.",
  FOUND_EXPIRED: "Found on Google — this post is now marked as published. It's too old for Sendlo to update or remove it.",
  NOT_FOUND: "No matching post was found on Google. If you published it only recently, wait a few minutes and check again.",
  AMBIGUOUS:
    "Google returned more than one possible match, so Sendlo can't tell which one is this post. Check your Google Business Profile and contact support if you need help.",
  FAILED: "Google couldn't be checked right now. Nothing was changed — try again later.",
};

export const MARK_NOT_PUBLISHED_EXPLANATION =
  "The recent check didn't find this post on Google. Confirming lets you publish it again — and publishing again " +
  "creates a new Google post. If you're not sure whether it's already on Google, don't confirm: check your Google " +
  "Business Profile first.";

/**
 * GMB-12I-1: the PUBLISH_UNKNOWN resolution controls. "Check Google" is read-only on Google and never retries a
 * publish. "Mark as not published" appears only when the BACKEND says it is allowed (a recent NOT_FOUND check),
 * always behind an explicit confirmation. There is no retry button here: once the server moves the post to
 * PUBLISH_FAILED, the existing retry control appears from server state. The Google post id is never shown.
 */
export function PostPublicationCheck({
  post,
  verify,
}: {
  post: GmbPost;
  verify: ReturnType<typeof useVerifyPostPublication>;
}) {
  const mark = useMarkPostNotPublished(post.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const check = post.publication_check ?? null;
  const busy = verify.isPending || mark.isPending;
  const error = verify.error ?? mark.error;

  return (
    <div className="mt-2 space-y-2">
      {error != null && <ErrorBanner message={gmbLiveActionMessage(error)} />}
      {check && (
        <p role="status" className="text-xs">
          {PUBLICATION_CHECK_MESSAGES[check.outcome] ?? PUBLICATION_CHECK_MESSAGES.FAILED}
          {formatDateTime(check.checked_at) ? (
            <span className="text-muted-foreground"> · checked {formatDateTime(check.checked_at)}</span>
          ) : null}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => {
            mark.reset();
            verify.mutate();
          }}
        >
          {verify.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Search className="size-3.5" aria-hidden="true" />}
          {verify.isPending ? "Checking Google…" : "Check Google"}
        </Button>
        {check?.can_mark_not_published && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              verify.reset();
              setConfirmOpen(true);
            }}
          >
            {mark.isPending ? "Saving…" : "Mark as not published"}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => !mark.isPending && setConfirmOpen(open)}
        title="Mark this post as not published?"
        description={MARK_NOT_PUBLISHED_EXPLANATION}
        confirmLabel="Yes, it's not on Google"
        loading={mark.isPending}
        onConfirm={() => mark.mutate(undefined, { onSettled: () => setConfirmOpen(false) })}
      />
    </div>
  );
}
