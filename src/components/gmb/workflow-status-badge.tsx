import { AlertTriangle, Archive, CheckCheck, CheckCircle2, CircleHelp, CircleSlash, Pencil, Sparkles, User, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Presentation {
  label: string;
  icon: LucideIcon;
  className: string;
}

/**
 * Shared status presentation, keyed by the backend's `workflow_status` string. Every entry carries a
 * text label AND an icon, so state is never conveyed by colour alone. It covers the reply workflow's six
 * statuses and the Local Post workflow's extra PUBLISH_UNKNOWN (the other names are shared). Anything
 * unrecognised renders its raw value rather than being dropped.
 */
const PRESENTATION: Record<string, Presentation> = {
  GENERATED: { label: "AI draft", icon: Sparkles, className: "text-foreground" },
  EDITED: { label: "Edited", icon: Pencil, className: "text-foreground" },
  APPROVED: { label: "Approved", icon: CheckCircle2, className: "bg-success/15 text-emerald-800 dark:text-success" },
  PUBLISHED: { label: "Published", icon: CheckCheck, className: "bg-success/15 text-emerald-800 dark:text-success" },
  PUBLISH_FAILED: { label: "Publish failed", icon: AlertTriangle, className: "border-destructive/40 text-destructive" },
  CONFLICT: { label: "Conflicts with Google", icon: AlertTriangle, className: "border-warning text-foreground" },
  PUBLISH_UNKNOWN: { label: "Publish outcome unknown", icon: AlertTriangle, className: "border-warning text-foreground" },
  UNPUBLISHED: { label: "Removed from Google", icon: CircleSlash, className: "text-muted-foreground" },
  DISCARDED: { label: "Discarded", icon: Archive, className: "text-muted-foreground" },
};

const UNKNOWN: Presentation = { label: "Status unknown", icon: CircleHelp, className: "text-muted-foreground" };

export function workflowStatusLabel(status: string | null | undefined): string {
  if (!status) return UNKNOWN.label;
  return Object.prototype.hasOwnProperty.call(PRESENTATION, status) ? PRESENTATION[status].label : status;
}

export function WorkflowStatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  const known = status && Object.prototype.hasOwnProperty.call(PRESENTATION, status) ? PRESENTATION[status] : null;
  const p = known ?? (status ? { ...UNKNOWN, label: status } : UNKNOWN);
  const Icon = p.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", p.className, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {p.label}
    </Badge>
  );
}

/**
 * GMB-9C/9I: who/what created a reply attempt — shared by the reply-workflow panel (detail) and the
 * review list (GMB-9H's `review.reply.origin`), so both read the SAME presentation of the SAME
 * backend field rather than two independently-drifting copies. A plain string on the wire (the
 * backend's own enum may grow — see `GmbReplyOrigin`'s own docstring), so an unrecognised value still
 * renders (its raw text), never silently drops.
 */
export function ReplyOriginBadge({ origin, className }: { origin: string | null | undefined; className?: string }) {
  if (!origin) return null;
  const automated = origin === "AUTOMATION";
  return (
    <Badge variant="outline" className={cn("gap-1 text-[10px]", automated ? undefined : "text-muted-foreground", className)}>
      {automated ? <Sparkles className="size-3" aria-hidden="true" /> : <User className="size-3" aria-hidden="true" />}
      {automated ? "Automated" : "Manual"}
    </Badge>
  );
}

/**
 * GMB-12H-2: shown next to (never instead of) a post's real workflow status when its CURRENT approval was
 * made by the system — i.e. the backend's own `approved_by === "AUTOMATION_RULE"`.
 */
export function AutoApprovedBadge({ approvedBy, className }: { approvedBy: string | null | undefined; className?: string }) {
  if (approvedBy !== "AUTOMATION_RULE") return null;
  return (
    <Badge variant="outline" className={cn("gap-1 text-[10px]", className)}>
      <Sparkles className="size-3" aria-hidden="true" />
      Auto-approved
    </Badge>
  );
}
