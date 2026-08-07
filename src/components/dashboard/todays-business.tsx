"use client";

import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { Construction, MessageSquare, Reply, Users, Target, Star, TrendingUp } from "lucide-react";
import { EmptyPanel } from "@/components/shared/empty-panel";

const METRICS = [
  { label: "Messages Sent", icon: MessageSquare },
  { label: "Comments Replied", icon: Reply },
  { label: "Customers Reached", icon: Users },
  { label: "Leads Generated", icon: Target },
  { label: "Review Requests", icon: Star },
  { label: "Success Rate", icon: TrendingUp },
];

// Flat placeholder series — purely to render the chart's shape/animation, not real data.
const PLACEHOLDER_SERIES = [
  { x: 0, y: 4 },
  { x: 1, y: 6 },
  { x: 2, y: 5 },
  { x: 3, y: 7 },
  { x: 4, y: 5 },
  { x: 5, y: 6 },
  { x: 6, y: 4 },
];

export function TodaysBusiness() {
  return (
    <EmptyPanel icon={Construction} title="Today's Business" message="Business insights are being built.">
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {METRICS.map((metric) => (
          <div key={metric.label} className="rounded-xl border border-border p-3">
            <metric.icon className="size-4 text-muted-foreground/60" />
            <p className="mt-2 text-[12.5px] font-medium">{metric.label}</p>
            <p className="text-[11.5px] text-muted-foreground">Tracking will appear here.</p>
          </div>
        ))}
      </div>

      <div className="h-24 opacity-30 grayscale">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={PLACEHOLDER_SERIES} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="todaysBusinessFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--muted-foreground)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--muted-foreground)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="y"
              stroke="var(--muted-foreground)"
              strokeWidth={2}
              fill="url(#todaysBusinessFill)"
              isAnimationActive
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </EmptyPanel>
  );
}
