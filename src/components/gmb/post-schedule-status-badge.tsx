import { AlertTriangle, CalendarClock, CheckCheck, CircleAlert, CircleHelp, Loader2, XCircle, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { scheduleStatusLabel } from "@/lib/gmbSchedule";
import { cn } from "@/lib/utils";
import type { GmbPostScheduleStatus } from "@/types/gmb";

/**
 * GMB-10F/10H-3: presentation for `GmbPostSchedule.status` — a SEPARATE map from
 * `workflow-status-badge.tsx` (post workflow), `post-media-status-badge.tsx` (image/Google-media), and
 * any future series/occurrence badge. Several of these string values (`CANCELLED`, `FAILED`,
 * `PUBLISHED`, `PUBLISHING`) intentionally collide in spelling but NOT in meaning with the other GMB
 * state machines — never merge these into one shared enum-to-label map (per the 10H audit's own
 * finding and every phase since).
 */
interface Presentation {
  icon: LucideIcon;
  className: string;
}

const PRESENTATION: Record<GmbPostScheduleStatus, Presentation> = {
  SCHEDULED: { icon: CalendarClock, className: "text-foreground" },
  PUBLISHING: { icon: Loader2, className: "border-warning text-foreground" },
  PUBLISHED: { icon: CheckCheck, className: "bg-success/15 text-emerald-800 dark:text-success" },
  FAILED: { icon: CircleAlert, className: "border-destructive/40 text-destructive" },
  UNKNOWN: { icon: AlertTriangle, className: "border-warning text-foreground" },
  MISSED: { icon: AlertTriangle, className: "border-warning text-foreground" },
  CANCELLED: { icon: XCircle, className: "text-muted-foreground" },
};

const UNKNOWN_PRESENTATION: Presentation = { icon: CircleHelp, className: "text-muted-foreground" };

/** `status` is `null`/`undefined` for "no active schedule" — renders nothing (matching
 * `ImageStatusBadge`/`GoogleMediaStatusBadge`'s own convention: absence is not a state to badge). */
export function ScheduleStatusBadge({ status, className }: { status: GmbPostScheduleStatus | null | undefined; className?: string }) {
  if (!status) return null;
  const p = (PRESENTATION as Record<string, Presentation>)[status] ?? UNKNOWN_PRESENTATION;
  const Icon = p.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", p.className, className)}>
      <Icon className={cn("size-3", status === "PUBLISHING" && "animate-spin")} aria-hidden="true" />
      {scheduleStatusLabel(status)}
    </Badge>
  );
}
