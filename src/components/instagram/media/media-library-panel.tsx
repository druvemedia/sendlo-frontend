"use client";

import { useState } from "react";
import { Loader2, RefreshCw, Clapperboard, Heart, MessageCircle, ChevronLeft, ChevronRight, Images } from "lucide-react";
import { useMediaList } from "@/hooks/instagram/useMediaList";
import { useSyncMedia } from "@/hooks/instagram/useSyncMedia";
import { MediaDetailDialog } from "@/components/instagram/media/media-detail-dialog";
import { EmptyPanel } from "@/components/shared/empty-panel";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;

interface MediaLibraryPanelProps {
  accountId?: string;
}

/** The one place in the app with real offset pagination — every other list endpoint is unpaginated. */
export function MediaLibraryPanel({ accountId }: MediaLibraryPanelProps) {
  const [offset, setOffset] = useState(0);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const { data, isLoading } = useMediaList(accountId, { limit: PAGE_SIZE, offset });
  const sync = useSyncMedia(accountId);

  if (!accountId) {
    return (
      <EmptyPanel
        icon={Images}
        title="Media Library"
        message="Connect an Instagram account to see your synced posts and reels here."
      />
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Media Library</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isLoading ? "Loading…" : `${total} synced post${total === 1 ? "" : "s"}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => sync.mutate()}
          disabled={sync.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-60"
        >
          <RefreshCw className={cn("size-3.5", sync.isPending && "animate-spin")} />
          Sync latest posts
        </button>
      </div>

      {isLoading ? (
        <div className="mt-6 flex justify-center">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl bg-secondary/60 p-6 text-center text-[12.5px] text-muted-foreground">
          No posts synced yet — tap &ldquo;Sync latest posts&rdquo; to pull your recent posts and reels.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {items.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveMediaId(m.id)}
                className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-secondary text-left"
              >
                {m.thumbnail_url || m.media_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.thumbnail_url ?? m.media_url ?? ""}
                    alt=""
                    className="size-full object-cover transition-transform group-hover:scale-105"
                  />
                ) : (
                  <div className="size-full bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]" />
                )}
                {m.media_product_type === "REELS" && (
                  <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    <Clapperboard className="size-2.5" />
                    Reel
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1.5 pt-4 text-[9.5px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="flex items-center gap-0.5">
                    <Heart className="size-2.5" />
                    {m.like_count ?? 0}
                  </span>
                  <span className="flex items-center gap-0.5">
                    <MessageCircle className="size-2.5" />
                    {m.comments_count ?? 0}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {(hasPrev || hasNext) && (
            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[12px] font-medium disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" />
                Previous
              </button>
              <span className="text-[11.5px] tabular-nums text-muted-foreground">
                {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </span>
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[12px] font-medium disabled:opacity-40"
              >
                Next
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      <MediaDetailDialog mediaId={activeMediaId} onClose={() => setActiveMediaId(null)} />
    </div>
  );
}
