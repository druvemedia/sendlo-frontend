"use client";

import { Area, AreaChart, ResponsiveContainer, XAxis, Tooltip } from "recharts";
import { format, parseISO, isToday } from "date-fns";
import { TrendPoint } from "@/types/analytics";

interface TrendChartProps {
  data: TrendPoint[];
  gradientId: string;
  height?: number;
}

/** A thin recharts wrapper shared by every analytics tab's daily trend. Data is always fully
 * zero-filled per calendar day server-side — no client-side gap-fill needed. If today is included,
 * it's still plotted (as 0, since today is never aggregated yet) but called out below the chart
 * rather than left looking like a real zero day. */
export function TrendChart({ data, gradientId, height = 140 }: TrendChartProps) {
  const includesToday = data.some((d) => isToday(parseISO(d.date)));

  if (data.length === 0) {
    return <div className="flex h-[140px] items-center justify-center text-[12px] text-muted-foreground">No data for this period yet.</div>;
  }

  return (
    <div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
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
            <Tooltip
              labelFormatter={(d) => (typeof d === "string" ? format(parseISO(d), "MMM d, yyyy") : d)}
              contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)" }}
            />
            <Area type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2} fill={`url(#${gradientId})`} isAnimationActive />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {includesToday && (
        <p className="mt-1.5 text-[10.5px] text-muted-foreground">Today&apos;s bucket shows 0 until tomorrow&apos;s hourly aggregation pass.</p>
      )}
    </div>
  );
}
