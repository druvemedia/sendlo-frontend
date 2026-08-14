"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X, Clapperboard, Heart, MessageCircle, ExternalLink, Loader2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useMediaDetail } from "@/hooks/instagram/useMediaDetail";

interface MediaDetailDialogProps {
  mediaId: string | null;
  onClose: () => void;
}

export function MediaDetailDialog({ mediaId, onClose }: MediaDetailDialogProps) {
  const { data: media, isLoading } = useMediaDetail(mediaId);

  return (
    <AnimatePresence>
      {mediaId && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-5 shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 text-muted-foreground hover:text-foreground"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>

            {isLoading || !media ? (
              <div className="flex h-64 items-center justify-center">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                <div className="relative aspect-square overflow-hidden rounded-xl bg-secondary">
                  {media.media_url || media.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={media.media_url ?? media.thumbnail_url ?? ""} alt="" className="size-full object-cover" />
                  ) : (
                    <div className="size-full bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]" />
                  )}
                  {media.media_product_type === "REELS" && (
                    <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-bold text-white">
                      <Clapperboard className="size-3" />
                      Reel
                    </span>
                  )}
                </div>

                {media.caption && <p className="mt-3 text-[13px] leading-relaxed">{media.caption}</p>}

                <div className="mt-3 flex items-center gap-4 text-[12.5px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Heart className="size-3.5" />
                    {media.like_count ?? 0}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle className="size-3.5" />
                    {media.comments_count ?? 0}
                  </span>
                  {media.posted_at && <span>{format(parseISO(media.posted_at), "MMM d, yyyy")}</span>}
                </div>

                {media.permalink && (
                  <a
                    href={media.permalink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary hover:underline"
                  >
                    View on Instagram
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
