import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { auditOutcomeLabel, auditSeverityLabel, auditStatusLabel, scoreTone, type ScoreTone } from "@/lib/gmbAudit";

const SEVERITY_CLASS: Record<string, string> = {
  CRITICAL: "bg-destructive/15 text-destructive",
  HIGH: "bg-warning/25 text-amber-900 dark:text-warning",
  MEDIUM: "bg-warning/10 text-amber-800 dark:text-warning",
  LOW: "bg-secondary text-secondary-foreground",
  INFO: "bg-secondary text-muted-foreground",
};

export function AuditSeverityBadge({ severity }: { severity: string }) {
  return (
    <Badge variant="secondary" className={SEVERITY_CLASS[severity] ?? ""}>
      {auditSeverityLabel(severity)}
    </Badge>
  );
}

const OUTCOME_CLASS: Record<string, string> = {
  FAIL: "bg-destructive/10 text-destructive",
  PARTIAL: "bg-warning/15 text-amber-800 dark:text-warning",
  PASS: "bg-success/15 text-emerald-800 dark:text-success",
  UNKNOWN: "border-border text-muted-foreground",
  NA: "bg-secondary text-muted-foreground",
  OBSERVED: "bg-secondary text-secondary-foreground",
};

export function AuditOutcomeBadge({ outcome }: { outcome: string }) {
  return (
    <Badge variant={outcome === "UNKNOWN" ? "outline" : "secondary"} className={OUTCOME_CLASS[outcome] ?? ""}>
      {auditOutcomeLabel(outcome)}
    </Badge>
  );
}

export function AuditStatusBadge({ status }: { status: string }) {
  const cls =
    status === "COMPLETED"
      ? "bg-success/15 text-emerald-800 dark:text-success"
      : status === "PARTIAL"
        ? "bg-warning/15 text-amber-800 dark:text-warning"
        : status === "FAILED"
          ? "bg-destructive/10 text-destructive"
          : "";
  return (
    <Badge variant="secondary" className={cls}>
      {auditStatusLabel(status)}
    </Badge>
  );
}

const TONE_STROKE: Record<ScoreTone, string> = {
  good: "stroke-success",
  ok: "stroke-primary",
  warn: "stroke-warning",
  bad: "stroke-destructive",
  none: "stroke-muted",
};

/**
 * A 0–100 ring. A null score renders an empty ring and "Insufficient data" — never a 0 — because missing
 * data is not a bad result.
 */
export function ScoreRing({ score, size = 112, label }: { score: number | null; size?: number; label: string }) {
  const stroke = Math.max(6, Math.round(size / 12));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone = scoreTone(score);
  const filled = score === null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        {score !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * filled} ${c}`}
            className={TONE_STROKE[tone]}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" role="img" aria-label={label}>
        {score === null ? (
          <span className={cn("px-2 font-medium leading-tight text-muted-foreground", size >= 100 ? "text-xs" : "text-[10px]")}>
            Insufficient data
          </span>
        ) : (
          <>
            <span className={cn("font-semibold tabular-nums tracking-tight", size >= 100 ? "text-3xl" : "text-lg")}>{score}</span>
            <span className="text-[10px] text-muted-foreground">/ 100</span>
          </>
        )}
      </div>
    </div>
  );
}
