import { formatMetric } from "@/lib/businessAnalytics";

export interface Bar {
  key: string;
  label: string;
  value: number | null;
  /** Stands in for the number when there is none ("Reconnect needed") or adds to it. */
  detail?: string;
}

/** Ranked or ordered values as thin bars, one colour: the length says it, the number is written next to it. */
export function BarList({ bars, label, unit = "count" }: { bars: Bar[]; label: string; unit?: "count" | "percent" }) {
  const max = Math.max(...bars.map((b) => b.value ?? 0), 1);
  return (
    <ul aria-label={label} className="space-y-3">
      {bars.map((bar) => (
        <li key={bar.key}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate">{bar.label}</span>
            <span className="shrink-0 text-right">
              {bar.detail && <span className="mr-2 text-[12px] text-muted-foreground">{bar.detail}</span>}
              {bar.value !== null && <span className="font-semibold">{formatMetric(bar.value, unit)}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-r bg-secondary" aria-hidden="true">
            <div className="h-full rounded-r bg-[var(--series-1)]" style={{ width: `${((bar.value ?? 0) / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const FILLS = ["bg-[var(--series-1)]", "bg-[var(--series-2)]", "bg-[var(--muted-foreground)]"];

/** One whole in up to three parts. The names and numbers are in the legend; colour only links them to the bar. */
export function SplitBar({ label, parts }: { label: string; parts: Array<{ label: string; value: number }> }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  return (
    <div>
      <p className="text-[12.5px] font-medium">{label}</p>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        {total > 0 &&
          parts.map((p, i) => (p.value > 0 ? <div key={p.label} className={FILLS[i]} style={{ width: `${(p.value / total) * 100}%` }} /> : null))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${FILLS[i]}`} aria-hidden="true" />
            <span className="text-muted-foreground">{p.label}</span>
            <span className="font-semibold">{formatMetric(p.value, "count")}</span>
            {total > 0 && <span className="text-muted-foreground">({Math.round((p.value / total) * 100)}%)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
