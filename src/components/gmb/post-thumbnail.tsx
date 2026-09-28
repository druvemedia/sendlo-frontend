"use client";

import { useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { postThumbnailAlt } from "@/lib/gmbPostMedia";
import { cn } from "@/lib/utils";
import type { GmbPost } from "@/types/gmb";

/**
 * A post's generated thumbnail, or an appropriate placeholder when there isn't one — reused between the
 * post list row (compact) and the post detail view (larger). Renders from `post.image_url` exactly as
 * given (a public URL once `image_status === "SUCCEEDED"`); never fabricates one, and tolerates a broken
 * URL by falling back to the same placeholder a missing image gets (matching `ReviewMedia`'s own
 * `onError` convention — the one established broken-image-tolerant pattern in this codebase).
 */
export function PostThumbnail({
  post,
  size = "detail",
  className,
}: {
  post: Pick<GmbPost, "image_url" | "image_status" | "title" | "edited_title" | "post_type">;
  size?: "row" | "detail";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const dimension = size === "row" ? "size-12" : "aspect-video w-full max-w-xs";

  if (post.image_url && !failed) {
    return (
      <span className={cn("block overflow-hidden rounded-lg border border-border bg-secondary", dimension, className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={post.image_url}
          alt={postThumbnailAlt(post)}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return <PostThumbnailPlaceholder status={post.image_status} size={size} className={className} />;
}

/**
 * The no-image state — shown for a post with no `image_url` (any `image_status` other than SUCCEEDED, a
 * broken URL, or no image ever considered). Never renders a broken `<img>` or an empty gap.
 */
export function PostThumbnailPlaceholder({
  status,
  size = "detail",
  className,
}: {
  status: string | null | undefined;
  size?: "row" | "detail";
  className?: string;
}) {
  const dimension = size === "row" ? "size-12" : "aspect-video w-full max-w-xs";
  const generating = status === "PENDING";
  return (
    <span
      role="img"
      aria-label={generating ? "Thumbnail generating" : "No thumbnail"}
      className={cn(
        "flex items-center justify-center rounded-lg border border-dashed border-border bg-secondary/60 text-muted-foreground",
        dimension,
        className,
      )}
    >
      {generating ? (
        <Loader2 className={size === "row" ? "size-4 animate-spin" : "size-5 animate-spin"} aria-hidden="true" />
      ) : (
        <ImageOff className={size === "row" ? "size-4" : "size-5"} aria-hidden="true" />
      )}
    </span>
  );
}
