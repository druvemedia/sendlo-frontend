import Link from "next/link";
import { CheckCircle2, Clapperboard, ExternalLink, Heart, MessageCircle, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import type { CreatorMedia } from "@/types/media";

// Tapping a media card used to open Instagram (the whole card was a
// permalink <a>) instead of letting the creator scope an automation to that
// post — see docs/WORKFLOW_ENGINE_INTEGRATION.md §3/§10, "this is the fix for
// the earlier bug report where tapping media incorrectly opened Instagram
// instead of automation creation." "View on Instagram" is now its own small,
// explicit action, separate from the primary "Create Automation" one.
export function MediaCard({ media, hasAutomation }: { media: CreatorMedia; hasAutomation: boolean }) {
  const isReel = media.media_product_type === "REELS";
  const createHref = `/dashboard/automations/new?instagram_account_id=${encodeURIComponent(
    media.instagram_account_id
  )}&instagram_media_id=${encodeURIComponent(media.platform_media_id)}`;

  return (
    <div className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
      {media.thumbnail_url || media.media_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote Meta CDN URLs, not worth next/image remote-pattern config for a preview thumbnail
        <img
          src={media.thumbnail_url ?? media.media_url ?? undefined}
          alt={media.caption ?? "Instagram media"}
          className="size-full object-cover"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-xs text-muted-foreground">No preview</div>
      )}

      <div className="absolute top-2 left-2 flex flex-col gap-1">
        {isReel && (
          <Badge className="gap-1 bg-primary text-primary-foreground">
            <Clapperboard className="size-3" />
            Reel
          </Badge>
        )}
        {hasAutomation && (
          <Badge className="gap-1 bg-emerald-600 text-white">
            <CheckCircle2 className="size-3" />
            Automation attached
          </Badge>
        )}
      </div>

      {media.permalink && (
        <Button
          variant="secondary"
          size="icon-xs"
          className="absolute top-2 right-2 opacity-0 shadow transition-opacity group-hover:opacity-100"
          render={<a href={media.permalink} target="_blank" rel="noreferrer" title="View on Instagram" />}
        >
          <ExternalLink className="size-3.5" />
        </Button>
      )}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-black/80 to-transparent p-2 pt-6 text-white opacity-0 transition-opacity group-hover:opacity-100">
        <div className="flex items-center gap-2 text-xs">
          {media.like_count !== null && (
            <span className="flex items-center gap-1"><Heart className="size-3" />{formatNumber(media.like_count)}</span>
          )}
          {media.comments_count !== null && (
            <span className="flex items-center gap-1"><MessageCircle className="size-3" />{formatNumber(media.comments_count)}</span>
          )}
        </div>
        <Button size="sm" className="w-full" render={<Link href={createHref} />}>
          <Zap className="size-3.5" />
          Create automation
        </Button>
      </div>
    </div>
  );
}
