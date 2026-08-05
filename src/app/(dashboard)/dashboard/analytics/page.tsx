"use client";

import { useState } from "react";
import Link from "next/link";
// import { useQuery } from "@tanstack/react-query";
import type { DateRange } from "react-day-picker";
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
import { BarChart3, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { DateRangePicker } from "@/components/shared/date-range-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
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
// import { dashboardService } from "@/services/dashboard.service";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
// import { formatNumber } from "@/lib/format";

// const summaryConfig = {
//   messages: { label: "Messages", color: "var(--chart-1)" },
// } satisfies ChartConfig;

const barConfig = {
  priority: { label: "Priority", color: "var(--chart-1)" },
} satisfies ChartConfig;

const pieConfig = {
  enabled: { label: "Enabled", color: "var(--chart-1)" },
  disabled: { label: "Disabled", color: "var(--chart-4)" },
} satisfies ChartConfig;

const PIE_COLORS = ["var(--chart-1)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

// "Messages over time" and the 8 summary cards below are commented out — both
// are backed by dashboard.service.ts's mock branch, and no analytics/reporting
// endpoint exists in the real backend (frontend handbook §18-not-implemented.md
// §18.3). "Automations enabled vs disabled" and "Automations by priority" stay:
// both are derived from the real GET /automation response.
export default function AnalyticsPage() {
  // const { data: series, isLoading: seriesLoading } = useQuery({
  //   queryKey: ["dashboard-timeseries", "daily"],
  //   queryFn: () => dashboardService.getTimeSeries("daily"),
  // });
  const {
    data: automations,
    isLoading: automationsLoading,
    isError: automationsError,
    error,
    refetch,
  } = useAutomations();
  const { data: accounts } = useInstagramAccounts();

  // The Account/Automation filters and date range below used to be
  // uncontrolled `Select`s with no `onValueChange` — they looked interactive
  // but never touched the charts (FOUNDER_REVIEW.md, "dead filters" finding).
  // Wired here to the two real, backend-derived charts that exist today.
  const [accountFilter, setAccountFilter] = useState("all");
  const [automationFilter, setAutomationFilter] = useState("all");
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(Date.now() - 29 * 86400000),
    to: new Date(),
  });

  const filteredAutomations = automations?.filter((a) => {
    if (accountFilter !== "all" && a.instagram_account_id !== accountFilter) return false;
    if (automationFilter !== "all" && a.id !== automationFilter) return false;
    const createdAt = new Date(a.created_at);
    if (dateRange?.from && createdAt < dateRange.from) return false;
    if (dateRange?.to && createdAt > dateRange.to) return false;
    return true;
  });

  // const summary = [
  //   { label: "Messages", value: series?.reduce((s, p) => s + p.messages, 0) ?? 0 },
  //   { label: "Comments", value: series?.reduce((s, p) => s + p.comments, 0) ?? 0 },
  //   { label: "Delivered", value: Math.round((series?.reduce((s, p) => s + p.messages, 0) ?? 0) * 0.97) },
  //   { label: "Failed", value: Math.round((series?.reduce((s, p) => s + p.messages, 0) ?? 0) * 0.02) },
  //   { label: "Blocked", value: Math.round((series?.reduce((s, p) => s + p.messages, 0) ?? 0) * 0.01) },
  //   { label: "Click Rate", value: 34.8, suffix: "%" },
  //   { label: "Conversion Rate", value: 21.4, suffix: "%" },
  //   { label: "Follower Growth", value: 512 },
  // ];

  const statusCounts = filteredAutomations?.reduce<Record<string, number>>((acc, a) => {
    const key = a.enabled ? "enabled" : "disabled";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const pieData = Object.entries(statusCounts ?? {}).map(([status, count]) => ({ status, count }));

  const barData = filteredAutomations
    ?.slice()
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6)
    .map((a) => ({ name: a.keyword, priority: a.priority }));

  const hasNoAutomationsAtAll = !automationsLoading && automations?.length === 0;
  const hasNoResultsForFilters =
    !automationsLoading && !hasNoAutomationsAtAll && filteredAutomations?.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Analytics"
        description="Track your automations by account, match type, and priority."
        actions={<DateRangePicker value={dateRange} onChange={setDateRange} />}
      />

      <div className="flex flex-wrap gap-2">
        <Select value={accountFilter} onValueChange={(v) => setAccountFilter(v ?? "all")}>
          <SelectTrigger className="w-44">
            {/* Base UI's SelectValue shows the raw `value` unless given a
                render function — without this it would show the account's
                id, not its username, once a specific account is picked. */}
            <SelectValue placeholder="Instagram Account">
              {(v: string) => (v === "all" ? "All accounts" : `@${accounts?.find((a) => a.id === v)?.username ?? "…"}`)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All accounts</SelectItem>
            {accounts?.map((a) => (
              <SelectItem key={a.id} value={a.id}>@{a.username}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={automationFilter} onValueChange={(v) => setAutomationFilter(v ?? "all")}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Automation">
              {(v: string) => (v === "all" ? "All automations" : (automations?.find((a) => a.id === v)?.keyword ?? "…"))}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All automations</SelectItem>
            {automations?.map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.keyword}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* TODO(backend): no posts/media endpoint exists — see 18-not-implemented.md §18.5 */}
        {/*
        <Select defaultValue="all">
          <SelectTrigger className="w-36"><SelectValue placeholder="Post" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All posts</SelectItem>
          </SelectContent>
        </Select>
        */}
        {/* A separate "Keyword" filter was removed here — it never had real
            options beyond "All keywords" and is functionally redundant with
            the Automation filter above (each automation already is one
            keyword). See FOUNDER_REVIEW.md, "dead filters" finding. */}
      </div>

      {/*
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
      */}

      {automationsError ? (
        // No extra Card wrapper — QueryErrorState/EmptyState already render
        // their own dashed-border frame; see the identical fix on the
        // Dashboard's onboarding state (PRODUCT_UX_REVIEW.md).
        <QueryErrorState error={error} onRetry={() => refetch()} />
      ) : hasNoAutomationsAtAll ? (
        <EmptyState
          icon={BarChart3}
          title="Nothing to chart yet"
          description="Create an automation to see it broken down here."
          action={<Button render={<Link href="/dashboard/automations/new" />}><Plus className="size-4" />Create automation</Button>}
        />
      ) : hasNoResultsForFilters ? (
        <EmptyState
          icon={BarChart3}
          title="No automations match these filters"
          description="Try a different account, automation, or date range."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setAccountFilter("all");
                setAutomationFilter("all");
                setDateRange(undefined);
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          {/* TODO(backend): "Messages over time" removed — no analytics/reporting
              endpoint exists, see 18-not-implemented.md §18.3. Restore the
              lg:grid-cols-3 wrapper + lg:col-span-2 on this card once it's back. */}
          <Card className="mx-auto w-full max-w-md">
            <CardHeader><CardTitle>Automations enabled vs disabled</CardTitle></CardHeader>
            <CardContent>
              {automationsLoading ? (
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

          <Card>
            <CardHeader><CardTitle>Automations by priority</CardTitle></CardHeader>
            <CardContent>
              {automationsLoading ? (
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
        </>
      )}
    </div>
  );
}
