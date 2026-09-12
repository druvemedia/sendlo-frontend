"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { ButtonLink } from "@/components/reviews/button-link";
import { ReviewErrorState } from "@/components/reviews/review-states";
import { useReviewOverview } from "@/hooks/review/useReviewOverview";
import type { BusinessResponse } from "@/types/review";

/**
 * O-01 at-a-glance tile row — `GET /review/analytics/overview` (last 7 days).
 * The keys are read from the VERIFIED `totals` / `conversions` maps in
 * review-service/app/services/analytics_service.py (`_totals`, `_CONVERSIONS`):
 * `totals` → sessions_started, reviews_collected, reviews_generated,
 * reviews_copied, google_redirected, private_feedback_submitted, …
 * `conversions` → rating_to_positive, overall, … (each {numerator,denominator,pct}).
 * This is the ONLY analytics surface in FRONTEND-3 (O-10 full screen is FRONTEND-4).
 */
const COUNT_TILES: { key: string; label: string }[] = [
  { key: "sessions_started", label: "Sessions started" },
  { key: "reviews_collected", label: "Reviews collected" },
  { key: "reviews_generated", label: "AI reviews generated" },
  { key: "reviews_copied", label: "Reviews copied" },
  { key: "google_redirected", label: "Continued to Google" },
  { key: "private_feedback_submitted", label: "Private feedback" },
];

export function OverviewPanel({ business }: { business: BusinessResponse }) {
  const overview = useReviewOverview(business.id);

  return (
    <div className="space-y-5">
      <section aria-labelledby="ov-heading" className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 id="ov-heading" className="text-[15px] font-semibold tracking-tight">
            Last 7 days
          </h2>
          {!business.is_active && (
            <span className="text-xs text-warning">Business is inactive — customers see a closed page</span>
          )}
        </div>

        {overview.isPending ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {COUNT_TILES.map((t) => (
              <Skeleton key={t.key} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : overview.isError ? (
          <div className="mt-4">
            <ReviewErrorState error={overview.error} onRetry={() => overview.refetch()} />
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {COUNT_TILES.map((t) => {
                const value = overview.data.totals[t.key];
                return (
                  <div key={t.key} className="rounded-xl border border-border px-3.5 py-2.5">
                    <div className="text-[17px] font-semibold tabular-nums">
                      {value != null ? value.toLocaleString() : "—"}
                    </div>
                    <div className="text-[11px] text-muted-foreground">{t.label}</div>
                  </div>
                );
              })}
              <div className="rounded-xl border border-border px-3.5 py-2.5">
                <div className="text-[17px] font-semibold tabular-nums">
                  {formatPct(overview.data.conversions.rating_to_positive?.pct)}
                </div>
                <div className="text-[11px] text-muted-foreground">Rated 4&ndash;5&#9733;</div>
              </div>
              <div className="rounded-xl border border-border px-3.5 py-2.5">
                <div className="text-[17px] font-semibold tabular-nums">
                  {formatPct(overview.data.conversions.overall?.pct)}
                </div>
                <div className="text-[11px] text-muted-foreground">Session &rarr; Google</div>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              {overview.data.campaigns_in_scope} campaign
              {overview.data.campaigns_in_scope === 1 ? "" : "s"} in scope · {overview.data.date_from} &rarr;{" "}
              {overview.data.date_to}
            </p>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-[15px] font-semibold tracking-tight">Get set up</h2>
        <ol className="mt-3 space-y-1.5 text-sm text-muted-foreground">
          <li>1. Add a location with your Google review link.</li>
          <li>2. Create a campaign — you&rsquo;ll get a QR code and a public link.</li>
          <li>3. Turn on the services customers can review.</li>
          <li>4. Fill in your brand context so generated reviews sound like you.</li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink href={`/reviews?business=${business.id}&section=locations`}>Add a location</ButtonLink>
          <ButtonLink href={`/reviews?business=${business.id}&section=context`}>Brand context</ButtonLink>
          <ButtonLink href={`/reviews/analytics?business=${business.id}`}>Full analytics</ButtonLink>
        </div>
      </section>
    </div>
  );
}

function formatPct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${Math.round(v)}%`;
}
