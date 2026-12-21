"use client";

import dynamic from "next/dynamic";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { chartRows, formatMetric, periodLabel, shortDate, stateCopy, trendSummary } from "@/lib/businessAnalytics";
import type { AnalyticsMetric } from "@/types/businessAnalytics";
import { Card, CardHeader } from "./parts";

const TrendPlot = dynamic(() => import("./trend-plot"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-xl" />,
});

/** One figure per day, with the compared period dashed behind it, a sentence that says the same, and the numbers as a
 * table for whoever prefers them. */
export function TrendCard({ title, metric, action }: { title: string; metric: AnalyticsMetric; action?: ReactNode }) {
  const [table, setTable] = useState(false);
  const id = useId();
  const rows = chartRows(metric.trend, metric.compared_trend);
  const hasLine = rows.some((r) => r.current !== null);
  const compared = metric.compared_trend.length > 0 && metric.compared !== null;
  const copy = stateCopy(metric.state === "ok" || metric.state === "partial" ? "unavailable" : metric.state, metric.source);

  return (
    <Card aria-label={`${title}: trend`}>
      <CardHeader title={title} source={metric.source} action={action} />
      {!hasLine ? (
        <p className="py-12 text-center text-[13px] text-muted-foreground">
          <span className="block font-medium text-foreground">{copy.title}</span>
          {copy.detail}
        </p>
      ) : (
        <>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground" aria-label="Legend">
            {metric.period && (
              <li className="flex items-center gap-2">
                <span className="h-0.5 w-4 rounded bg-[var(--series-1)]" aria-hidden="true" />
                {periodLabel(metric.period)}
              </li>
            )}
            {compared && metric.compared && (
              <li className="flex items-center gap-2">
                <span className="w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden="true" />
                {periodLabel(metric.compared)}
              </li>
            )}
          </ul>
          {table ? (
            <div id={id} tabIndex={0} role="region" aria-label={`${title}: daily figures`} className="mt-3 max-h-[260px] overflow-auto rounded-xl border border-border">
              <table className="w-full text-left text-[12.5px] tabular-nums">
                <thead className="sticky top-0 bg-secondary">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Day</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Value</th>
                    {compared && <th scope="col" className="px-3 py-2 text-right font-medium">Compared day</th>}
                    {compared && <th scope="col" className="px-3 py-2 text-right font-medium">Value then</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.date} className="border-t border-border">
                      <th scope="row" className="px-3 py-1.5 font-normal whitespace-nowrap">{shortDate(r.date)}</th>
                      <td className="px-3 py-1.5 text-right">{r.current === null ? "No data" : formatMetric(r.current, metric.unit)}</td>
                      {compared && <td className="px-3 py-1.5 text-right whitespace-nowrap">{r.comparedDate ? shortDate(r.comparedDate) : "—"}</td>}
                      {compared && <td className="px-3 py-1.5 text-right">{r.compared === null ? "—" : formatMetric(r.compared, metric.unit)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div id={id} className="mt-3 h-[220px] sm:h-[260px]" aria-hidden="true">
              <TrendPlot rows={rows} unit={metric.unit} compared={compared} />
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 flex-1 basis-60 text-[12.5px] text-muted-foreground">{trendSummary(title, metric)}</p>
            <Button variant="ghost" size="sm" className="max-sm:-ml-2.5" aria-expanded={table} aria-controls={id} onClick={() => setTable((v) => !v)}>
              {table ? "Show chart" : "Show as table"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
