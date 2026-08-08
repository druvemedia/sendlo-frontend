"use client";

import { useMemo } from "react";
import { Check, Clapperboard, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMediaList } from "@/hooks/instagram/useMediaList";
import { useSyncMedia } from "@/hooks/instagram/useSyncMedia";
import { useMediaAutomationStatus } from "@/hooks/automation/useMediaAutomationStatus";
import { CreatorMedia } from "@/types/instagram";

interface MediaPickerProps {
  accountId: string;
  scope: "ALL" | "ONE";
  onScopeChange: (scope: "ALL" | "ONE") => void;
  selectedMediaId: string | null;
  onSelect: (media: CreatorMedia) => void;
}

export function MediaPicker({ accountId, scope, onScopeChange, selectedMediaId, onSelect }: MediaPickerProps) {
  const { data, isLoading } = useMediaList(accountId);
  const sync = useSyncMedia(accountId);
  const items = useMemo(() => data?.items ?? [], [data]);
  const mediaIds = useMemo(() => items.map((m) => m.platform_media_id), [items]);
  const { data: statusMap } = useMediaAutomationStatus(scope === "ONE" ? mediaIds : []);

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="mb-3 text-[13px] font-semibold">Which post is this for?</p>
      <div className="inline-flex rounded-[11px] border border-border bg-secondary p-[3px]">
        <button
          type="button"
          onClick={() => onScopeChange("ALL")}
          className={cn(
            "rounded-lg px-3.5 py-2 text-[12.5px] font-semibold text-muted-foreground",
            scope === "ALL" && "bg-card text-foreground shadow-sm"
          )}
        >
          All my posts
        </button>
        <button
          type="button"
          onClick={() => onScopeChange("ONE")}
          className={cn(
            "rounded-lg px-3.5 py-2 text-[12.5px] font-semibold text-muted-foreground",
            scope === "ONE" && "bg-card text-foreground shadow-sm"
          )}
        >
          Just one post
        </button>
      </div>

      {scope === "ONE" && (
        <div className="mt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11.5px] text-muted-foreground">
              {isLoading ? "Loading…" : `${items.length} recent post${items.length === 1 ? "" : "s"}`}
            </span>
            <button
              type="button"
              onClick={() => sync.mutate()}
              disabled={sync.isPending}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-border bg-card px-2.5 py-1.5 text-[12px] font-semibold disabled:opacity-60"
            >
              <RefreshCw className={cn("size-3.5", sync.isPending && "animate-spin")} />
              Sync latest posts
            </button>
          </div>

          {isLoading ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : items.length === 0 ? (
            <p className="rounded-xl bg-secondary/60 p-4 text-center text-[12.5px] text-muted-foreground">
              No posts synced yet — tap &ldquo;Sync latest posts&rdquo; to pull your recent posts and reels.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2.5">
              {items.map((m) => {
                const selected = selectedMediaId === m.platform_media_id;
                const hasRule = Boolean(statusMap?.[m.platform_media_id]) && !selected;
                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => onSelect(m)}
                    className={cn(
                      "relative aspect-square overflow-hidden rounded-xl border-2 bg-secondary",
                      selected ? "border-primary" : "border-transparent"
                    )}
                  >
                    {m.thumbnail_url || m.media_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.thumbnail_url ?? m.media_url ?? ""} alt="" className="size-full object-cover" />
                    ) : (
                      <div className="size-full bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]" />
                    )}
                    {m.media_product_type === "REELS" && (
                      <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        <Clapperboard className="size-2.5" />
                        Reel
                      </span>
                    )}
                    {hasRule && (
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-primary/85 px-1.5 py-0.5 text-[8.5px] font-bold text-white">
                        Rule attached
                      </span>
                    )}
                    {selected && (
                      <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-white">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
