"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";

export const fmtNum = (n: number | null | undefined): string =>
  n == null ? "—" : n.toLocaleString();

export const fmtPct = (v: number | null | undefined): string =>
  v == null ? "—" : `${(Math.round(v * 10) / 10).toFixed(1)}%`;

/** ▲ / ▼ delta with a text sign — never colour-only (WCAG 1.4.1). */
export function DeltaText({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="text-[11px] text-muted-foreground">no prior data</span>;
  if (value === 0) return <span className="text-[11px] text-muted-foreground">no change</span>;
  const up = value > 0;
  return (
    <span className={up ? "text-[11px] text-success" : "text-[11px] text-warning"}>
      {up ? "▲" : "▼"} {Math.abs(value).toFixed(1)}% vs previous
    </span>
  );
}

/**
 * Loading / error / empty wrapper shared by every analytics tab. `isEmpty`
 * renders the "no data in this range" state so a valid-but-empty period never
 * looks like a failure.
 */
export function AnalyticsSection({
  query,
  isEmpty,
  emptyLabel = "No data in this range yet.",
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => void };
  isEmpty?: boolean;
  emptyLabel?: string;
  children: ReactNode;
}) {
  if (query.isPending) return <ReviewLoading rows={4} label="Loading analytics" />;
  if (query.isError) return <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (isEmpty) {
    return (
      <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }
  return <>{children}</>;
}

/** A horizontal bar row with the value always shown as text next to it. */
export function BarRow({
  label,
  value,
  max,
  hint,
}: {
  label: string;
  value: number;
  max: number;
  hint?: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
      <span className="text-xs text-foreground">{label}</span>
      <span className="text-xs font-semibold tabular-nums">{fmtNum(value)}</span>
      <div
        className="col-span-2 h-2 overflow-hidden rounded-full bg-secondary"
        role="img"
        aria-label={`${label}: ${value}${hint ? ` (${hint})` : ""}`}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      {hint && <span className="col-span-2 -mt-0.5 text-[10.5px] text-muted-foreground">{hint}</span>}
    </div>
  );
}

/**
 * Chart / data-table toggle. The chart is the visual; the table is the text
 * alternative (plan §18.5). Defaults to the table so the content is readable
 * even before recharts lazy-loads.
 */
export function ChartWithData({
  chart,
  table,
  chartLabel,
}: {
  chart: ReactNode;
  table: ReactNode;
  chartLabel: string;
}) {
  const [showChart, setShowChart] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button
          size="xs"
          variant="outline"
          aria-pressed={showChart}
          onClick={() => setShowChart((v) => !v)}
        >
          {showChart ? "Show data table" : "Show chart"}
        </Button>
      </div>
      {showChart ? (
        <div role="img" aria-label={chartLabel}>
          {chart}
        </div>
      ) : (
        table
      )}
    </div>
  );
}
