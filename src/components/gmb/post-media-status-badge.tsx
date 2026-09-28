import { CheckCheck, CircleAlert, CircleCheck, Clock, ImageOff, Sparkles, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { googleMediaAttached, googleMediaStatusLabel, imageStatusLabel } from "@/lib/gmbPostMedia";
import { cn } from "@/lib/utils";
import type { GmbGoogleMediaStatus, GmbPostImageStatus } from "@/types/gmb";

/**
 * GMB-10H-2: two SEPARATE presentation maps, deliberately not merged into `workflow-status-badge.tsx`'s
 * shared map or into each other — `image_status` (Sendlo's own generation stage) and
 * `google_media_status` (Google's own publish-time outcome) are two independent state machines with
 * their own vocabularies (per the phase brief §A.3). A post's `workflow_status`/`schedule.status`/
 * `series` state each get their own badge elsewhere for the same reason.
 */

interface Presentation {
  icon: LucideIcon;
  className: string;
}

const IMAGE_PRESENTATION: Record<GmbPostImageStatus, Presentation> = {
  SKIPPED: { icon: ImageOff, className: "text-muted-foreground" },
  PENDING: { icon: Clock, className: "text-foreground" },
  SUCCEEDED: { icon: CircleCheck, className: "bg-success/15 text-emerald-800 dark:text-success" },
  FAILED: { icon: CircleAlert, className: "border-destructive/40 text-destructive" },
  EXPIRED: { icon: ImageOff, className: "text-muted-foreground" },
};

export function ImageStatusBadge({ status, className }: { status: GmbPostImageStatus | null | undefined; className?: string }) {
  if (!status) return null; // no image was ever considered for this post — nothing to badge
  const p = IMAGE_PRESENTATION[status] ?? { icon: ImageOff, className: "text-muted-foreground" };
  const Icon = p.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", p.className, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {imageStatusLabel(status)}
    </Badge>
  );
}

const GOOGLE_MEDIA_PRESENTATION: Record<GmbGoogleMediaStatus, Presentation> = {
  ATTACHED: { icon: CheckCheck, className: "bg-success/15 text-emerald-800 dark:text-success" },
  UNCONFIRMED: { icon: Sparkles, className: "border-warning text-foreground" },
  TEXT_ONLY_NO_IMAGE: { icon: ImageOff, className: "text-muted-foreground" },
  TEXT_ONLY_OBJECT_MISSING: { icon: ImageOff, className: "text-muted-foreground" },
  TEXT_ONLY_INELIGIBLE: { icon: ImageOff, className: "text-muted-foreground" },
  TEXT_ONLY_MEDIA_REJECTED: { icon: ImageOff, className: "text-muted-foreground" },
};

/**
 * Distinguishes "Google confirmed the photo" (ATTACHED/UNCONFIRMED) from every `TEXT_ONLY_*` outcome —
 * see `googleMediaAttached`'s own docstring: none of the latter alone means Google rejected anything, so
 * this never uses destructive styling for a `TEXT_ONLY_*` value.
 */
export function GoogleMediaStatusBadge({ status, className }: { status: GmbGoogleMediaStatus | null | undefined; className?: string }) {
  if (!status) return null; // no publish outcome recorded yet
  const p = GOOGLE_MEDIA_PRESENTATION[status] ?? { icon: googleMediaAttached(status) ? CheckCheck : ImageOff, className: "text-muted-foreground" };
  const Icon = p.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", p.className, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {googleMediaStatusLabel(status)}
    </Badge>
  );
}
