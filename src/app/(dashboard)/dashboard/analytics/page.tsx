"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/shared/page-header";
import { DateRangePicker } from "@/components/shared/date-range-picker";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { dashboardService } from "@/services/dashboard.service";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { formatNumber } from "@/lib/format";

const summaryConfig = {
  messages: { label: "Messages", color: "var(--chart-1)" },
} satisfies ChartConfig;

const barConfig = {
  priority: { label: "Priority", color: "var(--chart-1)" },
} satisfies ChartConfig;

const pieConfig = {
  enabled: { label: "Enabled", color: "var(--chart-1)" },
  disabled: { label: "Disabled", color: "var(--chart-4)" },
} satisfies ChartConfig;

const PIE_COLORS = ["var(--chart-1)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

export default function AnalyticsPage() {
  const { data: series, isLoading: seriesLoading } = useQuery({
    queryKey: ["dashboard-timeseries", "daily"],
    queryFn: () => dashboardService.getTimeSeries("daily"),
  });
  const { data: automations, isLoading: automationsLoading } = useAutomations();
  const { data: accounts } = useInstagramAccounts();

  const summary = [
    { label: "Messages", value: series?.reduce((s, p) => s + p.messages, 0) ?? 0 },
    { label: "Comments", value: series?.reduce((s, p) => s + p.comments, 0) ?? 0 },
    { label: "Delivered", value: Math.round((series?.reduce((s, p) => s + p.messages, 0) ?? 0) * 0.97) },
    { label: "Failed", value: Math.round((series?.reduce((s, p) => s + p.messages, 0) ?? 0) * 0.02) },
    { label: "Blocked", value: Math.round((series?.reduce((s, p) => s + p.messages, 0) ?? 0) * 0.01) },
    { label: "Click Rate", value: 34.8, suffix: "%" },
    { label: "Conversion Rate", value: 21.4, suffix: "%" },
    { label: "Follower Growth", value: 512 },
  ];

  const statusCounts = automations?.reduce<Record<string, number>>((acc, a) => {
    const key = a.enabled ? "enabled" : "disabled";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const pieData = Object.entries(statusCounts ?? {}).map(([status, count]) => ({ status, count }));

  const barData = automations
    ?.slice()
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6)
    .map((a) => ({ name: a.keyword, priority: a.priority }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Analytics"
        description="Track performance across every automation, account, and keyword."
        actions={<DateRangePicker />}
      />

      <div className="flex flex-wrap gap-2">
        <Select defaultValue="all">
          <SelectTrigger className="w-44"><SelectValue placeholder="Instagram Account" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All accounts</SelectItem>
            {accounts?.map((a) => (
              <SelectItem key={a.id} value={a.id}>@{a.username}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select defaultValue="all">
          <SelectTrigger className="w-44"><SelectValue placeholder="Automation" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All automations</SelectItem>
            {automations?.map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.keyword}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select defaultValue="all">
          <SelectTrigger className="w-36"><SelectValue placeholder="Post" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All posts</SelectItem>
          </SelectContent>
        </Select>
        <Select defaultValue="all">
          <SelectTrigger className="w-36"><SelectValue placeholder="Keyword" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All keywords</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {summary.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className="font-heading text-xl font-semibold">
                {s.suffix ? `${s.value}${s.suffix}` : formatNumber(s.value)}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Messages over time</CardTitle></CardHeader>
          <CardContent>
            {seriesLoading || !series ? (
              <Skeleton className="h-64 w-full rounded-lg" />
            ) : (
              <ChartContainer config={summaryConfig} className="h-64 w-full">
                <BarChart data={series}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="messages" fill="var(--color-messages)" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Automations enabled vs disabled</CardTitle></CardHeader>
          <CardContent>
            {automationsLoading || pieData.length === 0 ? (
              <Skeleton className="h-64 w-full rounded-lg" />
            ) : (
              <ChartContainer config={pieConfig} className="mx-auto aspect-square h-64">
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey="status" />} />
                  <Pie data={pieData} dataKey="count" nameKey="status" innerRadius={50} strokeWidth={4}>
                    {pieData.map((entry, i) => (
                      <Cell key={entry.status} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartLegend content={<ChartLegendContent nameKey="status" />} />
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Automations by priority</CardTitle></CardHeader>
        <CardContent>
          {automationsLoading || !barData || barData.length === 0 ? (
            <Skeleton className="h-64 w-full rounded-lg" />
          ) : (
            <ChartContainer config={barConfig} className="h-64 w-full">
              <BarChart data={barData} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={110} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="priority" fill="var(--color-priority)" radius={4} />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
