"use client";

import dynamic from "next/dynamic";
import { format, parseISO } from "date-fns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { AnalyticsSection, ChartWithData, fmtNum } from "@/components/reviews/analytics-shared";
import { useAnalyticsTimeseries, type AnalyticsFilters } from "@/hooks/review/useReviewAnalytics";
import { useAnalyticsParams } from "@/components/reviews/use-analytics-params";
import { REVIEW_TIMESERIES_METRICS, type ReviewTimeseriesMetric } from "@/types/review";

// recharts is loaded ONLY here, and only once this tab renders (plan §20 /
// perf budget: recharts must not be in the main bundle).
const AnalyticsTrendsChart = dynamic(() => import("@/components/reviews/analytics-trends-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[200px] w-full rounded-xl" />,
});

const METRIC_LABEL: Record<ReviewTimeseriesMetric, string> = {
  sessions_started: "Sessions started",
  sessions_rated: "Ratings given",
  reviews_collected: "Review words submitted",
  private_feedback: "Private feedback",
  reviews_generated: "AI reviews generated",
  reviews_copied: "Reviews copied",
  google_redirects: "Continued to Google",
};

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function TrendsTab({ filters, enabled }: { filters: AnalyticsFilters; enabled: boolean }) {
  const { metric, go } = useAnalyticsParams();
  const q = useAnalyticsTimeseries(filters, metric, { enabled });
  const points = q.data?.points ?? [];
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const empty = !!q.data && total === 0;

  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <label htmlFor="an-metric" className="block text-xs font-medium text-muted-foreground">
          Metric
        </label>
        <select
          id="an-metric"
          className={`${SELECT_CLASS} mt-1`}
          value={metric}
          onChange={(e) => go({ metric: e.target.value as ReviewTimeseriesMetric })}
        >
          {REVIEW_TIMESERIES_METRICS.map((m) => (
            <option key={m} value={m}>
              {METRIC_LABEL[m]}
            </option>
          ))}
        </select>
      </div>

      <AnalyticsSection query={q} isEmpty={empty}>
        {q.data && (
          <ChartWithData
            chartLabel={`${METRIC_LABEL[metric]} per day, ${q.data.date_from} to ${q.data.date_to}. Total ${total}.`}
            chart={<AnalyticsTrendsChart points={points} />}
            table={
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">{METRIC_LABEL[metric]}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {points.map((p) => (
                    <TableRow key={p.date}>
                      <TableCell>{format(parseISO(p.date), "MMM d, yyyy")}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(p.value)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            }
          />
        )}
      </AnalyticsSection>
    </div>
  );
}
