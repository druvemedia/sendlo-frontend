import { AlertTriangle, CheckCheck, CircleAlert, CircleHelp, Clock, PauseCircle, PlayCircle, Sparkles, XCircle, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { occurrenceStatusLabel, pausedReasonLabel, seriesStatusLabel } from "@/lib/gmbPostSeries";
import { cn } from "@/lib/utils";
import type { GmbPostSeriesOccurrenceStatus, GmbPostSeriesPausedReason, GmbPostSeriesStatus } from "@/types/gmb";

/**
 * GMB-10H-4: THREE separate presentation maps — series status, paused reason, and occurrence status —
 * each its own backend state machine, never merged with each other or with any other GMB status map
 * (post workflow, image, Google media, one-time schedule). All three share the one visual `Badge`
 * component, per the phase brief ("a shared visual Badge component is fine, a shared giant enum/status
 * map is not").
 */

interface Presentation {
  icon: LucideIcon;
  className: string;
}

const SERIES_PRESENTATION: Record<GmbPostSeriesStatus, Presentation> = {
  ACTIVE: { icon: PlayCircle, className: "bg-success/15 text-emerald-800 dark:text-success" },
  PAUSED: { icon: PauseCircle, className: "border-warning text-foreground" },
  COMPLETED: { icon: CheckCheck, className: "text-muted-foreground" },
  CANCELLED: { icon: XCircle, className: "text-muted-foreground" },
};

export function SeriesStatusBadge({ status, className }: { status: GmbPostSeriesStatus | null | undefined; className?: string }) {
  if (!status) return null;
  const p = (SERIES_PRESENTATION as Record<string, Presentation>)[status] ?? { icon: CircleHelp, className: "text-muted-foreground" };
  const Icon = p.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", p.className, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {seriesStatusLabel(status)}
    </Badge>
  );
}

/** Renders nothing when there's no reason to show (not paused, or the backend gave none) — a paused
 * series without a `SeriesStatusBadge` alongside it would be visually ambiguous, so callers should
 * always pair the two, never show this alone. */
export function SeriesPausedReasonBadge({ reason, className }: { reason: GmbPostSeriesPausedReason | null | undefined; className?: string }) {
  const label = pausedReasonLabel(reason);
  if (!label) return null;
  return (
    <Badge variant="outline" className={cn("gap-1 border-warning text-foreground", className)}>
      <AlertTriangle className="size-3" aria-hidden="true" />
      {label}
    </Badge>
  );
}

const OCCURRENCE_PRESENTATION: Record<GmbPostSeriesOccurrenceStatus, Presentation> = {
  PENDING_GENERATION: { icon: Clock, className: "text-muted-foreground" },
  GENERATING: { icon: Sparkles, className: "text-foreground" },
  AWAITING_APPROVAL: { icon: Clock, className: "border-warning text-foreground" },
  SCHEDULED: { icon: Clock, className: "text-foreground" },
  PUBLISHING: { icon: Clock, className: "border-warning text-foreground" },
  PUBLISHED: { icon: CheckCheck, className: "bg-success/15 text-emerald-800 dark:text-success" },
  FAILED: { icon: CircleAlert, className: "border-destructive/40 text-destructive" },
  UNKNOWN: { icon: AlertTriangle, className: "border-warning text-foreground" },
  GENERATION_FAILED: { icon: CircleAlert, className: "border-destructive/40 text-destructive" },
  EXPIRED: { icon: XCircle, className: "text-muted-foreground" },
  SKIPPED: { icon: XCircle, className: "text-muted-foreground" },
  CANCELLED: { icon: XCircle, className: "text-muted-foreground" },
  MISSED: { icon: AlertTriangle, className: "border-warning text-foreground" },
};

export function OccurrenceStatusBadge({ status, className }: { status: GmbPostSeriesOccurrenceStatus | null | undefined; className?: string }) {
  if (!status) return null;
  const p = (OCCURRENCE_PRESENTATION as Record<string, Presentation>)[status] ?? { icon: CircleHelp, className: "text-muted-foreground" };
  const Icon = p.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", p.className, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {occurrenceStatusLabel(status)}
    </Badge>
  );
}
