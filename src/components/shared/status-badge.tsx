import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  connected: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  published: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  paused: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  expiring: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  draft: "bg-muted text-muted-foreground border-border",
  archived: "bg-muted text-muted-foreground border-border",
  disconnected: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20",
  failed: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20",
  not_connected: "bg-muted text-muted-foreground border-border",
  inactive: "bg-muted text-muted-foreground border-border",
};

const STATUS_LABELS: Record<string, string> = {
  not_connected: "Not connected",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("capitalize", STATUS_STYLES[status] ?? "bg-muted text-muted-foreground", className)}
    >
      <span
        className={cn(
          "mr-1.5 size-1.5 rounded-full",
          status === "active" || status === "connected" || status === "published" || status === "paid"
            ? "bg-emerald-500"
            : status === "paused" || status === "expiring" || status === "pending"
              ? "bg-amber-500"
              : status === "disconnected" || status === "failed"
                ? "bg-red-500"
                : "bg-muted-foreground"
        )}
      />
      {STATUS_LABELS[status] ?? status.replace(/_/g, " ")}
    </Badge>
  );
}
