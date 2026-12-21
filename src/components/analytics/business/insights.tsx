import Link from "next/link";
import { AlertTriangle, ChevronRight, Lightbulb, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AnalyticsInsight } from "@/types/businessAnalytics";
import type { DashboardChange, DashboardSection } from "./use-dashboard-params";

const SEVERITY = {
  attention: { label: "Needs attention", Icon: AlertTriangle, tone: "bg-warning/15 text-amber-900 dark:text-warning" },
  info: { label: "Worth knowing", Icon: Lightbulb, tone: "bg-secondary text-foreground" },
  positive: { label: "Going well", Icon: TrendingUp, tone: "bg-success/15 text-emerald-800 dark:text-success" },
} as const;

const TARGET: Record<AnalyticsInsight["section"], DashboardSection> = {
  google: "google",
  reviews: "reviews",
  posts: "posts",
  locations: "google",
};

/** The first three of the server's rule-based findings. Each states figures that are on the page it links to. */
export function InsightList({ insights, buildHref }: { insights: AnalyticsInsight[]; buildHref: (next: DashboardChange) => string }) {
  if (insights.length === 0) return null;
  return (
    <section aria-label="Insights">
      <h2 className="text-[15px] font-semibold tracking-tight">What stands out</h2>
      <ul className="mt-2.5 grid gap-3 lg:grid-cols-3">
        {insights.slice(0, 3).map((insight) => {
          const { label, Icon, tone } = SEVERITY[insight.severity];
          const reconnect = insight.code === "reconnect_google";
          return (
            <li key={`${insight.code}-${insight.location_id ?? ""}`}>
              <Link
                href={reconnect ? "/gmb?section=connection" : buildHref({ section: TARGET[insight.section], location: insight.location_id ?? undefined })}
                className="group flex h-full items-start gap-3 rounded-2xl border border-border bg-card p-4 outline-none transition-colors hover:border-ring/60 focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tone)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-[11.5px] font-medium text-muted-foreground">{label}</span>
                  <span className="block text-[13.5px] font-semibold leading-snug">{insight.title}</span>
                  <span className="mt-0.5 block text-[12.5px] text-muted-foreground">{insight.detail}</span>
                </span>
                <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
