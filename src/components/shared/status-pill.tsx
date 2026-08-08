import { cn } from "@/lib/utils";

interface StatusPillProps {
  icon: React.ReactNode;
  children: React.ReactNode;
  tone?: "success" | "destructive" | "muted";
}

export function StatusPill({ icon, children, tone = "muted" }: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium",
        tone === "success" && "text-success",
        tone === "destructive" && "text-destructive",
        tone === "muted" && "text-muted-foreground"
      )}
    >
      {icon}
      {children}
    </span>
  );
}
