import { TrendingUp, TrendingDown } from "lucide-react";
import { MetricBlock } from "@/types/analytics";
import { cn } from "@/lib/utils";

function formatValue(value: number | null, format?: (v: number) => string) {
  if (value === null) return "—";
  return format ? format(value) : value.toLocaleString();
}

function GrowthBadge({ growthPct, previousPeriod }: { growthPct: number | null; previousPeriod: number | null }) {
  if (growthPct === null) {
    const label = previousPeriod === null ? "New" : "—";
    return <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{label}</span>;
  }
  const positive = growthPct >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
        positive ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
      )}
    >
      <Icon className="size-2.5" />
      {Math.abs(growthPct)}%
    </span>
  );
}

interface KpiTileProps {
  label: string;
  block: MetricBlock;
  format?: (value: number) => string;
}

/** A MetricBlock-shaped tile — value + growth badge vs. the preceding equal-length period.
 * `growth_pct: null` always renders "New"/"—", never a misleading "0%". */
export function KpiTile({ label, block, format }: KpiTileProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <p className="text-[11.5px] font-medium text-muted-foreground">{label}</p>
      <div className="mt-1.5 flex items-center gap-2">
        <p className="text-[19px] font-semibold tracking-tight">{formatValue(block.value, format)}</p>
        <GrowthBadge growthPct={block.growth_pct} previousPeriod={block.previous_period} />
      </div>
    </div>
  );
}

interface SimpleStatTileProps {
  label: string;
  value: number | null;
  format?: (value: number) => string;
}

/** For endpoints that return bare numbers instead of a MetricBlock (e.g. GET /analytics/automation) —
 * no growth badge, since there's no previous_period to compare against. */
export function SimpleStatTile({ label, value, format }: SimpleStatTileProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <p className="text-[11.5px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-[19px] font-semibold tracking-tight">{formatValue(value, format)}</p>
    </div>
  );
}
