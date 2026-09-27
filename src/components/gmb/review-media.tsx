"use client";

import { useState } from "react";
import { ImageOff, PlayCircle } from "lucide-react";
import type { GmbReviewMediaItem } from "@/types/gmb";

/**
 * GMB-9A: the review's own attached photos/videos, rendered from the Google-hosted URLs the backend
 * supplies — Sendlo never downloads, caches, or re-hosts them (contract: `thumbnail_url`/`video_url`
 * are of undocumented lifetime). A thumbnail that fails to load falls back to a plain placeholder
 * rather than a broken image or an empty gap; a video opens the ORIGINAL `video_url` in a new tab
 * (no in-app player is built — this is Google-hosted content, not Sendlo's to embed with any
 * particular player behaviour).
 */
export function ReviewMedia({ media }: { media: GmbReviewMediaItem[] }) {
  if (media.length === 0) return null;

  return (
    <div role="group" aria-label="Review media" className="flex flex-wrap gap-2">
      {media.map((item, i) => (
        <MediaThumb key={`${item.thumbnail_url}-${i}`} item={item} />
      ))}
    </div>
  );
}

function MediaThumb({ item }: { item: GmbReviewMediaItem }) {
  const [failed, setFailed] = useState(false);
  const label = item.label || (item.type === "VIDEO" ? "Video attached to this review" : "Photo attached to this review");

  const content = failed ? (
    <span className="flex size-20 items-center justify-center rounded-lg border border-dashed border-border bg-secondary/60 text-muted-foreground">
      <ImageOff className="size-4" aria-hidden="true" />
    </span>
  ) : (
    <span className="relative block size-20 overflow-hidden rounded-lg border border-border bg-secondary">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.thumbnail_url} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      {item.type === "VIDEO" && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
          <PlayCircle className="size-6 text-white" aria-hidden="true" />
        </span>
      )}
    </span>
  );

  if (item.type === "VIDEO" && item.video_url && !failed) {
    return (
      <a
        href={item.video_url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${label} — open video`}
        className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {content}
      </a>
    );
  }

  return (
    <span role="img" aria-label={label}>
      {content}
    </span>
  );
}
