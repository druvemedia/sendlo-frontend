"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Inbox } from "lucide-react";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { ReplyWorkflowPanel } from "@/components/gmb/reply-workflow-panel";
import { ReviewMedia } from "@/components/gmb/review-media";
import { ReviewerAvatar } from "@/components/gmb/reviewer-avatar";
import { StarRating, reviewerName } from "@/components/gmb/review-inbox-items";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbReview } from "@/hooks/gmb/useGmbReviews";
import { isGmbNotFound } from "@/lib/gmbErrors";
import { googleReplyStateLabel } from "@/lib/gmbReply";

export const REVIEW_UNAVAILABLE_MESSAGE = "This review is no longer available.";

/**
 * One opened review + its reply workflow (loaded only now — never per row of the list). A 404 means the
 * review was hard-deleted when Google's retention window expired (or isn't yours): that's shown as
 * "no longer available", never as a retryable server error, and `onUnavailable` lets the parent close
 * the detail and go back to the list. The review id is only ever in the URL, never in browser storage.
 *
 * `locationId` is the location the workspace is working in. A review whose own `gmb_location_id` differs
 * (e.g. a hand-edited `?location=B&review=<A's review>`) is treated exactly like a missing one: never
 * rendered under the wrong location, and its reply workflow is never mounted. The backend still decides
 * access; this only keeps the screen consistent with the selected location.
 */
export function ReviewDetail({
  reviewId,
  locationId,
  backHref,
  onUnavailable,
}: {
  reviewId: string;
  locationId: string;
  backHref: string;
  onUnavailable: () => void;
}) {
  const query = useGmbReview(reviewId);
  const otherLocation = query.data !== undefined && query.data.gmb_location_id !== locationId;
  const unavailable = isGmbNotFound(query.error) || otherLocation;

  useEffect(() => {
    if (unavailable) onUnavailable();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unavailable]);

  const back = (
    <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-3.5" aria-hidden="true" /> All reviews
    </Link>
  );

  if (query.isPending) return <GmbLoading rows={3} label="Loading review" />;

  if (unavailable) {
    return (
      <div className="space-y-3">
        {back}
        <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Inbox className="size-4.5" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold">{REVIEW_UNAVAILABLE_MESSAGE}</p>
          <p className="max-w-xs text-xs text-muted-foreground">
            Google only lets Sendlo keep reviews for a limited time. Go back to the list to see what&apos;s current.
          </p>
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-3">
        {back}
        <GmbErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    );
  }

  const review = query.data;
  const posted = formatDateTime(review.google_create_time);
  const updated = formatDateTime(review.google_update_time);
  const stateLabel = googleReplyStateLabel(review.google_reply_state);
  const replyUrl = review.google_review_reply_url?.startsWith("https://") ? review.google_review_reply_url : null;

  return (
    <div className="space-y-4">
      {back}

      <article aria-label="Customer review" className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Customer review</p>
        <div className="flex items-start gap-3">
          <ReviewerAvatar review={review} className="mt-0.5 size-9 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-tight">{reviewerName(review)}</h2>
              {posted && <span className="text-xs text-muted-foreground">Posted {posted}</span>}
            </div>
            <StarRating rating={review.star_rating} />
            <p className="whitespace-pre-wrap text-sm">{review.comment || <span className="text-muted-foreground">No written comment.</span>}</p>
            <ReviewMedia media={review.media} />
            {updated && updated !== posted && <p className="text-[11px] text-muted-foreground">Updated {updated}</p>}
          </div>
        </div>
      </article>

      <section aria-labelledby={`gmb-google-reply-${review.id}`} className="rounded-2xl border border-border bg-card p-4">
        <h3 id={`gmb-google-reply-${review.id}`} className="text-[13px] font-semibold">
          Reply currently on Google
        </h3>
        {review.google_reply_comment ? (
          <>
            <p className="mt-1.5 whitespace-pre-wrap text-sm">{review.google_reply_comment}</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              {stateLabel && <span>{stateLabel}</span>}
              {replyUrl && (
                <a href={replyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                  View on Google <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              )}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">No reply on Google yet.</p>
        )}
      </section>

      <ReplyWorkflowPanel review={review} onUnavailable={onUnavailable} />
    </div>
  );
}
