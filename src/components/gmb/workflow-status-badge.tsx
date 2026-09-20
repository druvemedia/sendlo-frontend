import { AlertTriangle, CheckCheck, CheckCircle2, CircleHelp, Pencil, Sparkles, type LucideIcon } from "lucide-react";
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
