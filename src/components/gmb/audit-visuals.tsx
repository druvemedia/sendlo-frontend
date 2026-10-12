import { cn } from "@/lib/utils";
import { AUDIT_OUTCOME_ORDER, outcomeCount, outcomeLegend } from "@/lib/gmbAuditCopy";

/*
 * GMB-AUDIT-UX-2 visual primitives. Every status has its own SHAPE and fill as well as colour — needs fixing = solid
 * circle with a cross, partly met = triangle, looks good = tinted ring with a tick, couldn't check = dashed ring,
 * doesn't apply = ring with a bar, for information = square with a dot — and always sits next to text or inside a
 * labelled group, so grayscale and colour-blind readers get the same information.
 */

const MARK: Record<string, (s: string) => React.ReactNode> = {
  FAIL: () => (
    <>
      <circle cx="8" cy="8" r="7.2" className="fill-destructive" />
      <path d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2" className="stroke-white" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  PARTIAL: () => <path d="M8 1L15.2 14.6H.8z" className="fill-amber-600 dark:fill-warning" />,
  PASS: () => (
    <>
      <circle cx="8" cy="8" r="6.8" className="fill-success/25 stroke-emerald-700 dark:stroke-success" strokeWidth="1.6" />
      <path d="M4.9 8.2l2.1 2.1 4.1-4.5" fill="none" className="stroke-emerald-700 dark:stroke-success" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  UNKNOWN: () => (
    <circle cx="8" cy="8" r="6.8" className="fill-card stroke-muted-foreground" strokeWidth="1.6" strokeDasharray="2.3 1.9" />
  ),
  NA: () => (
    <>
      <circle cx="8" cy="8" r="6.8" className="fill-card stroke-muted-foreground" strokeWidth="1.6" />
      <path d="M4.6 8h6.8" className="stroke-muted-foreground" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  OBSERVED: () => (
    <>
      <rect x="1.3" y="1.3" width="13.4" height="13.4" rx="3" className="fill-card stroke-primary" strokeWidth="1.6" />
      <circle cx="8" cy="8" r="2" className="fill-primary" />
    </>
  ),
};

/** A status shape. Decorative: the outcome is always also written next to it (or in the group's label). */
export function StatusMark({ outcome, size = 16, className }: { outcome: string; size?: number; className?: string }) {
  const draw = MARK[outcome] ?? MARK.OBSERVED;
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" focusable="false" className={cn("shrink-0", className)}>
      {draw(outcome)}
    </svg>
  );
}

export type OutcomeCounts = Partial<Record<string, number>>;

export function countsSummary(counts: OutcomeCounts): string {
  return AUDIT_OUTCOME_ORDER.filter((o) => counts[o]).map((o) => outcomeCount(o, counts[o] ?? 0)).join(", ");
}

/** One mark per check, grouped by status: the strip's length is the number of checks in the area. */
export function CheckStrip({ counts, size = 12, className }: { counts: OutcomeCounts; size?: number; className?: string }) {
  const seq = AUDIT_OUTCOME_ORDER.flatMap((o) => Array.from({ length: counts[o] ?? 0 }, () => o));
  if (!seq.length) return null;
  return (
    <span role="img" aria-label={countsSummary(counts)} className={cn("flex min-w-0 flex-wrap gap-[3px]", className)}>
      {seq.map((o, i) => (
        <StatusMark key={i} outcome={o} size={size} />
      ))}
    </span>
  );
}

const DIAL_TONE: Record<string, string> = {
  EXCELLENT: "stroke-emerald-600 dark:stroke-success",
  GOOD: "stroke-primary",
  NEEDS_ATTENTION: "stroke-amber-500 dark:stroke-warning",
  POOR: "stroke-destructive",
  ACTION_REQUIRED: "stroke-destructive",
};

/**
 * The health dial: the stored score as an arc in its band colour, and — when the risk gate caps the score — a tick
 * at the cap. A missing score draws an empty dial with "No score" (never 0).
 */
export function HealthDial({ score, band, cap, label, size = 190 }: {
  score: number | null;
  band: string;
  cap: number | null;
  label: string;
  size?: number;
}) {
  const r = 80;
  const c = 2 * Math.PI * r;
  const a = cap === null ? 0 : (cap / 100) * 2 * Math.PI - Math.PI / 2;
  const small = size < 140;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 190 190" width={size} height={size} aria-hidden="true">
        <circle cx="95" cy="95" r={r} fill="none" strokeWidth="16" className="stroke-muted" />
        {score !== null && (
          <circle cx="95" cy="95" r={r} fill="none" strokeWidth="16" strokeLinecap="round"
            strokeDasharray={`${(c * Math.max(0, Math.min(100, score))) / 100} ${c}`} transform="rotate(-90 95 95)"
            className={DIAL_TONE[band] ?? "stroke-primary"} />
        )}
        {cap !== null && (
          <line x1={95 + 68 * Math.cos(a)} y1={95 + 68 * Math.sin(a)} x2={95 + 92 * Math.cos(a)} y2={95 + 92 * Math.sin(a)}
            className="stroke-foreground" strokeWidth="3" strokeLinecap="round" />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {score === null ? (
          <span className="px-3 text-sm font-medium text-muted-foreground">No score</span>
        ) : (
          <>
            <span className={cn("font-bold leading-none tracking-tight tabular-nums", small ? "text-3xl" : "text-5xl")}>{score}</span>
            {!small && <span className="mt-1 text-xs text-muted-foreground">out of 100</span>}
          </>
        )}
      </div>
    </div>
  );
}

const BAR_SEGMENT: Record<string, string> = {
  FAIL: "bg-destructive text-white",
  PARTIAL: "bg-amber-600 text-white dark:bg-warning dark:text-background",
  PASS: "bg-success/25 text-foreground",
  UNKNOWN: "border-[1.5px] border-dashed border-muted-foreground/70 text-foreground",
};

/** The result breakdown: one bar of the scored results with the count printed in each segment, plus a written key. */
export function ResultBar({ counts }: { counts: OutcomeCounts }) {
  const keys = ["FAIL", "PARTIAL", "PASS", "UNKNOWN"].filter((k) => (counts[k] ?? 0) > 0);
  const known = ["FAIL", "PARTIAL", "PASS", "UNKNOWN"].some((k) => counts[k] !== undefined);
  if (!known) {
    return <p className="text-sm text-muted-foreground">Result counts aren&apos;t available for this audit.</p>;
  }
  return (
    <div className="space-y-2.5">
      {keys.length > 0 && (
        <div className="flex h-7 gap-[3px]" aria-hidden="true">
          {keys.map((k) => (
            <span key={k} style={{ flexGrow: counts[k] }}
              className={cn("grid min-w-7 place-items-center rounded-md text-xs font-bold tabular-nums", BAR_SEGMENT[k])}>
              {counts[k]}
            </span>
          ))}
        </div>
      )}
      <ul aria-label="Checks by result" className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {["FAIL", "PARTIAL", "PASS", "UNKNOWN"].map((k) => (
          <li key={k} className="inline-flex items-center gap-1.5">
            <StatusMark outcome={k} size={14} />
            {counts[k] === undefined ? (
              <span className="text-muted-foreground">— {outcomeLegend(k).toLowerCase()}</span>
            ) : (
              <span>
                <span className="font-semibold tabular-nums">{counts[k]}</span> {outcomeCount(k, counts[k] ?? 0).replace(/^\d+ /, "")}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatusLegend({ className }: { className?: string }) {
  return (
    <ul aria-label="What the marks mean" className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground", className)}>
      {AUDIT_OUTCOME_ORDER.map((o) => (
        <li key={o} className="inline-flex items-center gap-1.5">
          <StatusMark outcome={o} size={13} />
          {outcomeLegend(o)}
        </li>
      ))}
    </ul>
  );
}
