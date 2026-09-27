import Link from "next/link";
import { AlertTriangle, Images, MessageSquareReply, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/components/gmb/format";
import { ReviewerAvatar } from "@/components/gmb/reviewer-avatar";
import { ReplyOriginBadge, WorkflowStatusBadge } from "@/components/gmb/workflow-status-badge";
import type { GmbReview } from "@/types/gmb";

/** Never colour-only: filled stars for the eye, plus text ("4 out of 5 stars") for everyone else. */
export function StarRating({ rating }: { rating: number | null }) {
  if (rating === null) return <span className="text-xs text-muted-foreground">No star rating</span>;
  const clamped = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="inline-flex">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className={i < clamped ? "size-3.5 fill-warning text-warning" : "size-3.5 text-muted-foreground/40"} />
        ))}
      </span>
      <span className="text-xs text-muted-foreground">
        {clamped} out of 5 stars
      </span>
    </span>
  );
}

/** An anonymous reviewer's name is never shown, even if one were present in the payload. */
export function reviewerName(review: Pick<GmbReview, "reviewer_anonymous" | "reviewer_display_name">): string {
  if (review.reviewer_anonymous) return "Anonymous reviewer";
  return review.reviewer_display_name || "Google user";
}

/**
 * GMB-9H/9I: `review.reply` is a summary already present on every row of `GET
 * /gmb/locations/{id}/reviews` (populated server-side via ONE batched query for the whole page — see
 * that endpoint's own docs) — this reads it directly and NEVER issues a per-row request for it. `null`
 * means no reply has been generated for this review yet, shown as no badge at all (a review with
 * literally nothing to report isn't "needing attention"). A held automation attempt (a non-null
 * `hold_reason` on an otherwise ordinary GENERATED/EDITED/APPROVED row) gets one extra "Needs
 * attention" badge — the same distinction `reply-workflow-panel.tsx`'s own hold-reason notice draws,
 * reused here rather than re-derived.
 */
function ReplySummaryBadges({ reply }: { reply: GmbReview["reply"] }) {
  if (!reply) return null;
  const heldWithoutStatusChange =
    reply.hold_reason != null && reply.workflow_status != null && ["GENERATED", "EDITED", "APPROVED"].includes(reply.workflow_status);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <ReplyOriginBadge origin={reply.origin} />
      <WorkflowStatusBadge status={reply.workflow_status} />
      {heldWithoutStatusChange && (
        <Badge variant="outline" className="gap-1 border-warning text-[10px] text-foreground">
          <AlertTriangle className="size-3" aria-hidden="true" />
          Needs attention
        </Badge>
      )}
    </span>
  );
}

/** One row per review. GMB-9H/9I: `review.reply` (a batched list-level summary — see
 * `ReplySummaryBadges`'s own comment) is shown inline; nothing here ever fetches a per-review reply
 * status — that stays lazy, loaded only once a review is actually opened (`ReplyWorkflowPanel`). */
export function ReviewInboxItems({
  reviews,
  hrefForReview,
}: {
  reviews: GmbReview[];
  hrefForReview: (reviewId: string) => string;
}) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border">
      {reviews.map((r) => {
        const when = formatDateTime(r.google_create_time);
        return (
          <li key={r.id}>
            <Link href={hrefForReview(r.id)} className="flex items-start gap-3 px-4 py-3 hover:bg-secondary/60">
              <ReviewerAvatar review={r} className="mt-0.5 size-8 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{reviewerName(r)}</span>
                  {when && <span className="text-xs text-muted-foreground">{when}</span>}
                </span>
                <span className="mt-1 block">
                  <StarRating rating={r.star_rating} />
                </span>
                <span className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground">
                  {r.comment || "No written comment."}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5">
                  {r.media.length > 0 && (
                    <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">
                      <Images className="size-3" aria-hidden="true" />
                      {r.media.length} attachment{r.media.length === 1 ? "" : "s"}
                    </Badge>
                  )}
                  {r.google_reply_comment && (
                    <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">
                      <MessageSquareReply className="size-3" aria-hidden="true" />
                      Replied on Google
                    </Badge>
                  )}
                  <ReplySummaryBadges reply={r.reply} />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
