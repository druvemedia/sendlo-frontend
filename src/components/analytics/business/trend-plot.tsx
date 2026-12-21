"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMetric, shortDate, type ChartRow } from "@/lib/businessAnalytics";
import type { MetricUnit } from "@/types/businessAnalytics";

const AXIS = { fontSize: 11, fill: "var(--muted-foreground)" };

function TrendTooltip({ active, payload, unit }: { active?: boolean; payload?: Array<{ payload: ChartRow }>; unit: MetricUnit }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-[12px] shadow-md">
      <p className="flex items-center gap-2">
        <span className="h-0.5 w-3 rounded bg-[var(--series-1)]" />
        <span className="font-semibold">{row.current === null ? "No data" : formatMetric(row.current, unit)}</span>
        <span className="text-muted-foreground">{shortDate(row.date)}</span>
      </p>
      {row.comparedDate && (
        <p className="mt-1 flex items-center gap-2">
          <span className="w-3 border-t-2 border-dashed border-muted-foreground" />
          <span className="font-medium">{row.compared === null ? "No data" : formatMetric(row.compared, unit)}</span>
          <span className="text-muted-foreground">{shortDate(row.comparedDate)}</span>
        </p>
      )}
    </div>
  );
}

/** Loaded through `next/dynamic` (trend-card.tsx), so recharts stays out of the page's own bundle. A day without data
 * is a gap in the line, never a 0. */
export default function TrendPlot({ rows, unit, compared }: { rows: ChartRow[]; unit: MetricUnit; compared: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} axisLine={false} tickLine={false} minTickGap={36} tickMargin={8} />
        <YAxis
          allowDecimals={unit === "rating"}
          width={40}
          tick={AXIS}
          axisLine={false}
          tickLine={false}
          domain={[0, "auto"]}
          tickFormatter={(v: number) => (v >= 10_000 ? `${Math.round(v / 100) / 10}K` : formatMetric(v, unit === "rating" ? "count" : unit))}
        />
        <Tooltip content={<TrendTooltip unit={unit} />} cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }} isAnimationActive={false} />
        {compared && (
          <Line
            dataKey="compared"
            type="linear"
            stroke="var(--muted-foreground)"
            strokeOpacity={0.75}
            strokeWidth={1.5}
            strokeDasharray="5 4"
            dot={false}
            activeDot={false}
            isAnimationActive={false}
          />
        )}
        <Area dataKey="current" type="linear" stroke="none" fill="var(--series-1)" fillOpacity={0.1} isAnimationActive={false} activeDot={false} />
        <Line
          dataKey="current"
          type="linear"
          stroke="var(--series-1)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
          // A single known day between two gaps has no line to be on; show it as a dot.
          dot={({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) => {
            const i = index ?? -1;
            const alone = rows[i]?.current != null && rows[i - 1]?.current == null && rows[i + 1]?.current == null;
            return alone && cx !== undefined && cy !== undefined ? (
              <circle key={i} cx={cx} cy={cy} r={4} fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} />
            ) : (
              <g key={i} />
            );
          }}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
