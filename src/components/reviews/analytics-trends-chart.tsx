"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";
import type { ReviewAnalyticsTimeseriesPoint } from "@/types/review";

/**
 * The only `<svg>` chart in O-10. Split into its own module so `next/dynamic`
 * keeps `recharts` out of every bundle except the Trends tab of
 * `/reviews/analytics` (verified in the build report). A data-table alternative
 * is always available via `ChartWithData`.
 */
export default function AnalyticsTrendsChart({
  points,
  height = 200,
}: {
  points: ReviewAnalyticsTimeseriesPoint[];
  height?: number;
}) {
  if (points.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center text-xs text-muted-foreground">
        No data for this period.
      </div>
    );
  }
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="rv-trend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => format(parseISO(d), "MMM d")}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            allowDecimals={false}
            width={28}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            labelFormatter={(d) => (typeof d === "string" ? format(parseISO(d), "MMM d, yyyy") : String(d))}
            contentStyle={{
              fontSize: 12,
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--card)",
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="url(#rv-trend)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
