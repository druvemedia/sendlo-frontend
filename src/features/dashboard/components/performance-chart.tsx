"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { dashboardService } from "@/services/dashboard.service";
import { formatDate } from "@/lib/format";

const chartConfig = {
  messages: { label: "Messages", color: "var(--chart-1)" },
  comments: { label: "Comments", color: "var(--chart-2)" },
} satisfies ChartConfig;

type Range = "daily" | "weekly" | "monthly";

export function PerformanceChart() {
  const [range, setRange] = useState<Range>("daily");

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-timeseries", range],
    queryFn: () => dashboardService.getTimeSeries(range),
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Messages &amp; comments</CardTitle>
        <Tabs value={range} onValueChange={(v) => setRange(v as Range)}>
          <TabsList>
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        {isLoading || !data ? (
          <Skeleton className="h-64 w-full rounded-lg" />
        ) : (
          <ChartContainer config={chartConfig} className="h-64 w-full">
            <AreaChart data={data} margin={{ left: -16, right: 8 }}>
              <defs>
                <linearGradient id="fillMessages" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-messages)" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="var(--color-messages)" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="fillComments" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-comments)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--color-comments)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
                tickFormatter={(value) => formatDate(value).replace(/, \d{4}$/, "")}
              />
              <ChartTooltip content={<ChartTooltipContent indicator="dot" labelFormatter={(v) => formatDate(v)} />} />
              <Area
                dataKey="comments"
                type="monotone"
                fill="url(#fillComments)"
                stroke="var(--color-comments)"
                strokeWidth={2}
                stackId="a"
              />
              <Area
                dataKey="messages"
                type="monotone"
                fill="url(#fillMessages)"
                stroke="var(--color-messages)"
                strokeWidth={2}
                stackId="b"
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
