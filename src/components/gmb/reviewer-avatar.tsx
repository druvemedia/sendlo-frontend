"use client";

import { useState } from "react";
import { User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GmbReview } from "@/types/gmb";

/**
 * GMB-9A: the reviewer's Google profile photo, or a generic placeholder — for an anonymous reviewer,
 * a review with no photo, OR a photo URL that fails to load (Google-hosted, undocumented lifetime;
 * see `GmbReviewMediaItem`'s own docstring for the same caveat on review media). Plain `<img>`, same
 * convention as the Instagram module's own external-CDN images (`src/components/instagram/**`) —
 * never `next/image`, never re-hosted through Sendlo.
 */
export function ReviewerAvatar({
  review,
  className,
}: {
  review: Pick<GmbReview, "reviewer_profile_photo_url" | "reviewer_anonymous">;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = !review.reviewer_anonymous && !failed ? review.reviewer_profile_photo_url : null;

  if (!url) {
    return (
      <span
        className={cn("flex items-center justify-center rounded-full bg-secondary text-muted-foreground", className)}
        aria-hidden="true"
      >
        <User className="size-4" />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className={cn("rounded-full object-cover", className)}
      onError={() => setFailed(true)}
    />
  );
}
