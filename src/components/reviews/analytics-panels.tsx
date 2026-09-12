"use client";

import { useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AnalyticsSection,
  BarRow,
  DeltaText,
  fmtNum,
  fmtPct,
} from "@/components/reviews/analytics-shared";
import {
  useAnalyticsCampaigns,
  useAnalyticsFunnel,
  useAnalyticsOverview,
  useAnalyticsRatings,
  useAnalyticsServices,
  type AnalyticsFilters,
} from "@/hooks/review/useReviewAnalytics";

type PanelProps = { filters: AnalyticsFilters; enabled: boolean };

/* ------------------------------------------------------------------ Overview */

const OVERVIEW_TILES: { key: string; label: string }[] = [
  { key: "sessions_started", label: "Sessions started" },
  { key: "rating_selected", label: "Ratings given" },
  { key: "questionnaire_completed", label: "Questionnaires completed" },
  { key: "reviews_collected", label: "Review words submitted" },
  { key: "reviews_generated", label: "AI reviews generated" },
  { key: "reviews_copied", label: "Reviews copied" },
  { key: "google_redirected", label: "Continued to Google" },
  { key: "private_feedback_submitted", label: "Private feedback" },
];

export function OverviewTab({ filters, enabled }: PanelProps) {
  const q = useAnalyticsOverview(filters, { enabled });
  const empty = !!q.data && (q.data.totals.sessions_started ?? 0) === 0;
  return (
    <AnalyticsSection query={q} isEmpty={empty}>
      {q.data && (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {q.data.campaigns_in_scope} campaign{q.data.campaigns_in_scope === 1 ? "" : "s"} in scope ·{" "}
            {q.data.date_from} &rarr; {q.data.date_to}
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {OVERVIEW_TILES.map((t) => (
              <div key={t.key} className="rounded-xl border border-border px-3.5 py-2.5">
                <div className="text-[17px] font-semibold tabular-nums">
                  {fmtNum(q.data.totals[t.key] ?? 0)}
                </div>
                <div className="text-[11px] text-muted-foreground">{t.label}</div>
                <div className="mt-0.5">
                  <DeltaText value={q.data.deltas_vs_previous_period[t.key]} />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <ConversionTile label="Rated 4–5★" c={q.data.conversions.rating_to_positive} />
            <ConversionTile label="Completed → collected" c={q.data.conversions.questionnaire_completed_to_collected} />
            <ConversionTile label="Session → Google" c={q.data.conversions.overall} />
          </div>
        </div>
      )}
    </AnalyticsSection>
  );
}

function ConversionTile({
  label,
  c,
}: {
  label: string;
  c: { numerator: number; denominator: number; pct: number | null } | undefined;
}) {
  return (
    <div className="rounded-xl border border-border px-3.5 py-2.5">
      <div className="text-[17px] font-semibold tabular-nums">{fmtPct(c?.pct)}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      {c && (
        <div className="mt-0.5 text-[10.5px] text-muted-foreground tabular-nums">
          {fmtNum(c.numerator)} / {fmtNum(c.denominator)}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- Funnel */

export function FunnelTab({ filters, enabled }: PanelProps) {
  const q = useAnalyticsFunnel(filters, { enabled });
  const stages = q.data?.stages ?? [];
  const max = stages.length ? stages[0].count : 0;
  const empty = !!q.data && max === 0;
  return (
    <AnalyticsSection query={q} isEmpty={empty}>
      {q.data && (
        <div className="space-y-3">
          <ol className="space-y-3">
            {stages.map((s) => (
              <li key={s.key}>
                <BarRow
                  label={s.label}
                  value={s.count}
                  max={max}
                  hint={
                    s.step_conversion_pct != null
                      ? `${fmtPct(s.step_conversion_pct)} of previous step`
                      : undefined
                  }
                />
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">
            Overall session → Google conversion: <strong>{fmtPct(q.data.overall_conversion_pct)}</strong>
          </p>
        </div>
      )}
    </AnalyticsSection>
  );
}

/* ------------------------------------------------------------------- Ratings */

export function RatingsTab({ filters, enabled }: PanelProps) {
  const q = useAnalyticsRatings(filters, { enabled });
  const empty = !!q.data && q.data.total === 0;
  return (
    <AnalyticsSection query={q} isEmpty={empty}>
      {q.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-border px-3.5 py-2.5">
              <div className="text-[17px] font-semibold tabular-nums">
                {q.data.average != null ? q.data.average.toFixed(2) : "—"}
              </div>
              <div className="text-[11px] text-muted-foreground">Average rating</div>
            </div>
            <div className="rounded-xl border border-border px-3.5 py-2.5">
              <div className="text-[17px] font-semibold tabular-nums">{fmtPct(q.data.positive_pct)}</div>
              <div className="text-[11px] text-muted-foreground">Positive (4–5★)</div>
            </div>
            <div className="rounded-xl border border-border px-3.5 py-2.5">
              <div className="text-[17px] font-semibold tabular-nums">{fmtNum(q.data.total)}</div>
              <div className="text-[11px] text-muted-foreground">Ratings total</div>
            </div>
          </div>
          <ol className="space-y-2">
            {["5", "4", "3", "2", "1"].map((star) => (
              <li key={star}>
                <BarRow
                  label={`${star}★`}
                  value={q.data.distribution[star] ?? 0}
                  max={q.data.total}
                />
              </li>
            ))}
          </ol>
        </div>
      )}
    </AnalyticsSection>
  );
}

/* ----------------------------------------------------------------- sortable */

type SortDir = "asc" | "desc";
function useSort<T extends string>(initial: T) {
  const [key, setKey] = useState<T>(initial);
  const [dir, setDir] = useState<SortDir>("desc");
  const onSort = (k: T) => {
    if (k === key) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setKey(k);
      setDir("desc");
    }
  };
  const ariaSort = (k: T): "ascending" | "descending" | "none" =>
    k === key ? (dir === "asc" ? "ascending" : "descending") : "none";
  return { key, dir, onSort, ariaSort };
}

function SortButton<T extends string>({
  col,
  label,
  sort,
}: {
  col: T;
  label: string;
  sort: { key: T; dir: SortDir; onSort: (k: T) => void };
}) {
  return (
    <button
      type="button"
      onClick={() => sort.onSort(col)}
      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
    >
      {label}
      <span aria-hidden="true" className="text-[10px] text-muted-foreground">
        {sort.key === col ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
      </span>
    </button>
  );
}

/* ----------------------------------------------------------------- Campaigns */

type CampCol =
  | "campaign_name"
  | "sessions_started"
  | "questionnaire_completed"
  | "reviews_collected"
  | "reviews_generated"
  | "reviews_copied"
  | "google_redirects"
  | "redirect_conversion_pct";

export function CampaignsTab({ filters, enabled }: PanelProps) {
  const q = useAnalyticsCampaigns(filters, { enabled });
  const sort = useSort<CampCol>("sessions_started");
  const rows = useMemo(() => {
    const list = [...(q.data?.campaigns ?? [])];
    list.sort((a, b) => {
      const av = a[sort.key] ?? (sort.key === "campaign_name" ? "" : 0);
      const bv = b[sort.key] ?? (sort.key === "campaign_name" ? "" : 0);
      if (typeof av === "string" && typeof bv === "string") {
        return sort.dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sort.dir === "asc" ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [q.data, sort.key, sort.dir]);
  const empty = !!q.data && rows.length === 0;

  return (
    <AnalyticsSection query={q} isEmpty={empty} emptyLabel="No campaigns with activity in this range.">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead aria-sort={sort.ariaSort("campaign_name")}>
              <SortButton col="campaign_name" label="Campaign" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("sessions_started")}>
              <SortButton col="sessions_started" label="Sessions" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("questionnaire_completed")}>
              <SortButton col="questionnaire_completed" label="Q. done" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("reviews_collected")}>
              <SortButton col="reviews_collected" label="Collected" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("reviews_generated")}>
              <SortButton col="reviews_generated" label="Generated" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("reviews_copied")}>
              <SortButton col="reviews_copied" label="Copied" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("google_redirects")}>
              <SortButton col="google_redirects" label="Google" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("redirect_conversion_pct")}>
              <SortButton col="redirect_conversion_pct" label="Redirect %" sort={sort} />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((c) => (
            <TableRow key={c.campaign_id}>
              <TableCell className="font-medium">
                {c.campaign_name}
                {!c.is_active && (
                  <span className="ml-1.5 text-[10px] text-muted-foreground">(paused)</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(c.sessions_started)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(c.questionnaire_completed)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(c.reviews_collected)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(c.reviews_generated)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(c.reviews_copied)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(c.google_redirects)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtPct(c.redirect_conversion_pct)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </AnalyticsSection>
  );
}

/* ------------------------------------------------------------------ Services */

type SvcCol =
  | "service_name"
  | "times_selected"
  | "sessions_completed"
  | "reviews_generated"
  | "reviews_copied";

export function ServicesTab({ filters, enabled }: PanelProps) {
  const q = useAnalyticsServices(filters, { enabled });
  const sort = useSort<SvcCol>("times_selected");
  const rows = useMemo(() => {
    const list = [...(q.data?.services ?? [])];
    list.sort((a, b) => {
      const av = a[sort.key] ?? (sort.key === "service_name" ? "" : 0);
      const bv = b[sort.key] ?? (sort.key === "service_name" ? "" : 0);
      if (typeof av === "string" && typeof bv === "string") {
        return sort.dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sort.dir === "asc" ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [q.data, sort.key, sort.dir]);
  const empty = !!q.data && rows.length === 0;

  return (
    <AnalyticsSection query={q} isEmpty={empty} emptyLabel="No service activity in this range.">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead aria-sort={sort.ariaSort("service_name")}>
              <SortButton col="service_name" label="Service" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("times_selected")}>
              <SortButton col="times_selected" label="Selected" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("sessions_completed")}>
              <SortButton col="sessions_completed" label="Completed" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("reviews_generated")}>
              <SortButton col="reviews_generated" label="Generated" sort={sort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={sort.ariaSort("reviews_copied")}>
              <SortButton col="reviews_copied" label="Copied" sort={sort} />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((s) => (
            <TableRow key={s.service_id}>
              <TableCell className="font-medium">{s.service_name}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(s.times_selected)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(s.sessions_completed)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(s.reviews_generated)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(s.reviews_copied)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </AnalyticsSection>
  );
}
