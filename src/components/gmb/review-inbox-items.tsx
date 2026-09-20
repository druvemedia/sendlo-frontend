import Link from "next/link";
import { MessageSquareReply, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/components/gmb/format";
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

/** One row per review. The list carries no reply workflow state, so none is shown or fetched here. */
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
            <Link href={hrefForReview(r.id)} className="block px-4 py-3 hover:bg-secondary/60">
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
              {r.google_reply_comment && (
                <span className="mt-2 block">
                  <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">
                    <MessageSquareReply className="size-3" aria-hidden="true" />
                    Replied on Google
                  </Badge>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
