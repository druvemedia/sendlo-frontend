"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";
import type { GmbAuditPerformanceSeries, GmbAuditPerformanceWeek } from "@/types/gmb";

/**
 * GMB-AUDIT-2 weekly Performance lines. Loaded via `next/dynamic` (see audit-performance.tsx) so recharts stays out
 * of every other bundle. One measure family per chart — never two y-scales. A week with no data is null and draws
 * as a gap, never as 0. Colors are the validated `--series-*` tokens in fixed order.
 */
export const SERIES_COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"] as const;

export default function AuditPerformanceChart({
  weeks,
  series,
  height = 220,
}: {
  weeks: GmbAuditPerformanceWeek[];
  series: Array<{ key: GmbAuditPerformanceSeries; label: string }>;
  height?: number;
}) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={weeks} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis
            dataKey="week_end"
            tickFormatter={(d: string) => format(parseISO(d), "MMM d")}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            allowDecimals={false}
            width={36}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            labelFormatter={(d) => (typeof d === "string" ? `Week ending ${format(parseISO(d), "MMM d, yyyy")}` : String(d))}
            formatter={(value, name) => [value === null || value === undefined ? "No data" : String(value), name]}
            contentStyle={{
              fontSize: 12,
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--card)",
              color: "var(--card-foreground)",
            }}
          />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }} />
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={SERIES_COLORS[i]}
              strokeWidth={2}
              // A week with data between two empty weeks draws no segment — show it as a dot so it isn't lost.
              dot={(props: { cx?: number; cy?: number; index?: number }) => {
                const idx = props.index ?? -1;
                const has = (j: number) => j >= 0 && j < weeks.length && weeks[j][s.key] !== null;
                const isolated = has(idx) && !has(idx - 1) && !has(idx + 1);
                return isolated && props.cx !== undefined && props.cy !== undefined ? (
                  <circle key={`${s.key}-${idx}`} cx={props.cx} cy={props.cy} r={4} fill={SERIES_COLORS[i]} stroke="var(--card)" strokeWidth={2} />
                ) : (
                  <g key={`${s.key}-${idx}`} />
                );
              }}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
