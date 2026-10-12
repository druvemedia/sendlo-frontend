"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarCheck, ChevronDown, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AuditOutcomeBadge } from "@/components/gmb/audit-badges";
import {
  auditSourceReason,
  auditSourceStateLabel,
  findingByCheck,
  formatMonthRange,
  formatPeriod,
  performanceTrendTiles,
} from "@/lib/gmbAudit";
import { plainRefs } from "@/lib/gmbAuditCopy";
import type { GmbAudit, GmbAuditFinding, GmbAuditPerformanceSeries, GmbAuditPerformanceWeek } from "@/types/gmb";

/**
 * GMB-AUDIT-2 report sections: Performance, Search terms, Verification & booking links. Every section is optional —
 * it renders nothing for audits that ran before AUDIT-2, when the source was unavailable, or once Google evidence has
 * expired — and nothing missing is ever shown as 0.
 */

const AuditPerformanceChart = dynamic(() => import("@/components/gmb/audit-performance-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[220px] w-full rounded-xl" />,
});

/**
 * GMB-AUDIT-UX-2: these sections sit under "More detail" and open on demand — a native disclosure, so the title is
 * the button, it works by keyboard, and nothing inside is removed from the page.
 */
function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
    <details className="group rounded-2xl border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <h3 id={id} className="text-sm font-semibold">
            {title}
          </h3>
          {subtitle && <span className="mt-0.5 block text-xs text-muted-foreground">{subtitle}</span>}
        </span>
        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-border px-4 pb-4 pt-3">{children}</div>
    </details>
    </section>
  );
}

/* ------------------------------------------------------------------------- performance */

const IMPRESSION_SERIES: Array<{ key: GmbAuditPerformanceSeries; label: string }> = [
  { key: "search_impressions", label: "Search" },
  { key: "maps_impressions", label: "Maps" },
];
const ACTION_SERIES: Array<{ key: GmbAuditPerformanceSeries; label: string }> = [
  { key: "calls", label: "Calls" },
  { key: "website_clicks", label: "Website clicks" },
  { key: "direction_requests", label: "Direction requests" },
];

/** "Oct 7, 2026" for an ISO date (YYYY-MM-DD), local calendar date, never shifted by time zone. */
function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function TrendIcon({ direction }: { direction: "up" | "down" | "flat" | null }) {
  const Icon = direction === "up" ? ArrowUpRight : direction === "down" ? ArrowDownRight : ArrowRight;
  return <Icon className="size-3.5" aria-hidden="true" />;
}

function directionText(direction: "up" | "down" | "flat" | null, changePct: number | null) {
  if (direction === null) return "Not enough data to compare";
  if (direction === "flat") return `About the same${changePct !== null ? ` (${changePct > 0 ? "+" : ""}${changePct}%)` : ""}`;
  return `${direction === "up" ? "Up" : "Down"}${changePct !== null ? ` ${Math.abs(changePct)}%` : ""}`;
}

function WeeksTable({ weeks }: { weeks: GmbAuditPerformanceWeek[] }) {
  const cols = [...IMPRESSION_SERIES, ...ACTION_SERIES];
  return (
    // Scrollable on small screens: focusable so keyboard users can scroll it (axe scrollable-region-focusable).
    <div className="max-h-72 overflow-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Weekly performance table">
      <table className="w-full min-w-[520px] text-xs">
        <caption className="sr-only">Weekly performance</caption>
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr>
            <th scope="col" className="px-2 py-1.5 text-left font-medium">
              Week ending
            </th>
            {cols.map((c) => (
              <th key={c.key} scope="col" className="px-2 py-1.5 text-right font-medium">
                {c.key.endsWith("impressions") ? `${c.label} impressions` : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {[...weeks].reverse().map((w) => (
            <tr key={w.week_end}>
              <th scope="row" className="px-2 py-1.5 text-left font-normal">
                {formatDay(w.week_end)}
              </th>
              {cols.map((c) => (
                <td key={c.key} className="px-2 py-1.5 text-right tabular-nums">
                  {w[c.key] === null ? <span className="text-muted-foreground">No data</span> : w[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PerformanceSection({ audit, findings }: { audit: GmbAudit; findings: GmbAuditFinding[] }) {
  const tiles = useMemo(() => performanceTrendTiles(findings), [findings]);
  const [view, setView] = useState<"chart" | "table">("chart");
  const perf = audit.performance;
  if (!perf && tiles.length === 0) {
    // An AUDIT-2+ audit whose Performance source wasn't collected says so (never shown as zero). AUDIT-1 audits
    // have no PERFORMANCE source, and expired evidence is explained elsewhere — both show nothing here.
    // `performance` is a key of every GMB-AUDIT-2+ response (null when not collected); without it this is an
    // older response and the domain card's "Insufficient data" is the whole story, exactly as before.
    const src = audit.result?.source_status?.PERFORMANCE;
    if (!("performance" in audit) || audit.evidence_available === false) return null;
    if (!src || src.state === "OK" || src.state === "TRUNCATED") return null;
    const reason = auditSourceReason(src.reason);
    return (
      <Section id="gmb-audit-performance" title="Customer actions on Google">
        <p role="note" className="text-sm text-muted-foreground">
          Customer-action data and search terms weren&apos;t collected for this audit ({auditSourceStateLabel(src.state).toLowerCase()}
          {reason ? ` — ${reason}` : ""}). This is missing data, not zero activity.
        </p>
      </Section>
    );
  }
  const through = perf ? formatDay(perf.data_through) : null;

  return (
    <Section
      id="gmb-audit-performance"
      title="Customer actions on Google"
      subtitle="How often your profile was shown and what people did, compared only with your own past results. Each viewer is counted once a day. This is not your position in search results."
    >
      {tiles.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <li key={t.key} className="rounded-xl border border-border p-3">
              <p className="text-xs text-muted-foreground">{t.label}</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{t.current.toLocaleString()}</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs">
                <TrendIcon direction={t.direction} />
                {directionText(t.direction, t.changePct)}
                <span className="text-muted-foreground">vs {t.previous.toLocaleString()}</span>
              </p>
              {t.period && <p className="mt-1 text-[11px] text-muted-foreground">{formatPeriod(t.period)}</p>}
            </li>
          ))}
        </ul>
      )}
      {tiles.length > 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Changes are observations, not a diagnosis — demand, seasons and Google itself all move these numbers. They
          are not part of the Customer actions score.
        </p>
      )}

      {perf && perf.weeks.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Weekly{through ? `, data through ${through}` : ""} (Google&apos;s data lags a few days)</p>
            <Button size="xs" variant="outline" aria-pressed={view === "table"} onClick={() => setView((v) => (v === "chart" ? "table" : "chart"))}>
              {view === "chart" ? "Show data table" : "Show charts"}
            </Button>
          </div>
          {view === "chart" ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <figure role="img" aria-label="Weekly times your profile was shown on Google Search and Maps">
                <figcaption className="mb-1 text-xs font-medium">Times your profile was shown</figcaption>
                <AuditPerformanceChart weeks={perf.weeks} series={IMPRESSION_SERIES} />
              </figure>
              <figure role="img" aria-label="Weekly calls, website clicks and direction requests">
                <figcaption className="mb-1 text-xs font-medium">Customer actions</figcaption>
                <AuditPerformanceChart weeks={perf.weeks} series={ACTION_SERIES} />
              </figure>
            </div>
          ) : (
            <WeeksTable weeks={perf.weeks} />
          )}
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------------ search terms */

const INPUT_CLASS =
  "h-8 w-full max-w-xs rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function countText(impressions: number | null, threshold: number | null) {
  if (impressions !== null) return impressions.toLocaleString();
  return threshold !== null ? `Fewer than ${threshold} — Google doesn't share the exact number` : "Google doesn't share the exact number";
}

/**
 * Google reports one value per term for the whole requested range — the sum of each month's unique viewers
 * (verified against the monthly API on 2026-10-11) — so the figures are period totals, never monthly values.
 */
export function searchTermsPeriodText(months: string | null, prevMonths: string | null): string {
  const current = months
    ? `These are totals for ${months}. Each month counts each viewer once.`
    : "These are totals for the period. Each month counts each viewer once.";
  return prevMonths ? `${current} Compared with ${prevMonths}.` : current;
}

export function SearchTermsSection({ audit }: { audit: GmbAudit }) {
  const kw = audit.search_keywords;
  const [query, setQuery] = useState("");
  const previous = useMemo(() => {
    const map = new Map<string, { impressions: number | null; threshold: number | null }>();
    for (const r of kw?.previous?.top ?? []) map.set(r.keyword, { impressions: r.impressions, threshold: r.threshold });
    return map;
  }, [kw]);
  if (!kw) return null; // not collected (or an AUDIT-1 audit / expired evidence) — not the same as "no terms"
  if (kw.current.top.length === 0) {
    const months = formatMonthRange(kw.current.months);
    return (
      <Section id="gmb-audit-search-terms" title="Search terms">
        <p className="text-sm text-muted-foreground">
          Google returned no search terms for this profile{months ? ` for ${months}` : ""}. The terms were checked —
          this is an empty result, not missing data.
        </p>
      </Section>
    );
  }
  const rows = kw.current.top.filter((r) => r.keyword.includes(query.trim().toLowerCase()));
  const months = formatMonthRange(kw.current.months);
  const prevMonths = kw.previous ? formatMonthRange(kw.previous.months) : null;

  return (
    <Section
      id="gmb-audit-search-terms"
      title="Search terms"
      subtitle={
        <>
          What people typed when your profile was shown. {searchTermsPeriodText(months, prevMonths)} Google hides small
          counts (shown as &ldquo;Fewer than&rdquo;). These are not search positions.
        </>
      }
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label className="sr-only" htmlFor="gmb-audit-term-filter">
          Filter search terms
        </label>
        <input
          id="gmb-audit-term-filter"
          className={INPUT_CLASS}
          placeholder="Filter terms"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="text-[11px] text-muted-foreground">
          Top {kw.current.top.length} of {kw.current.terms_reported}
          {kw.current.more_terms_not_collected ? "+" : ""} terms
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Search terms table">
        <table className="w-full min-w-[420px] text-xs">
          <caption className="sr-only">Search terms and how often they showed your profile</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="px-2 py-1.5 text-left font-medium">
                Search term
              </th>
              <th scope="col" className="px-2 py-1.5 text-right font-medium">
                {months ?? "Latest months"}
              </th>
              {kw.previous && (
                <th scope="col" className="px-2 py-1.5 text-right font-medium">
                  {prevMonths ?? "Earlier months"}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const p = previous.get(r.keyword);
              return (
                <tr key={r.keyword}>
                  <th scope="row" className="break-words px-2 py-1.5 text-left font-normal">
                    {r.keyword}
                  </th>
                  <td className="px-2 py-1.5 text-right tabular-nums">{countText(r.impressions, r.threshold)}</td>
                  {kw.previous && (
                    <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">
                      {p ? countText(p.impressions, p.threshold) : "Not in the top list"}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No terms match “{query}”.</p>}
    </Section>
  );
}

/* --------------------------------------------------------- verification & action links */

function asStrings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function StatusRow({ icon: Icon, label, finding }: { icon: typeof ShieldCheck; label: string; finding: GmbAuditFinding | undefined }) {
  if (!finding) return null;
  return (
    <li className="flex items-start gap-2.5 py-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium">{label}</span>
          <AuditOutcomeBadge outcome={finding.outcome} />
        </div>
        {/* UX-2.1: the badge already says the result; the stored "Meets: …" line is not repeated. */}
        {finding.evidence?.detail && <p className="text-xs text-muted-foreground">{plainRefs(finding.evidence.detail)}</p>}
      </div>
    </li>
  );
}

export function VerificationActionsSection({ findings }: { findings: GmbAuditFinding[] }) {
  const verification = findingByCheck(findings, "RSK_011");
  const compliance = findingByCheck(findings, "RSK_010");
  const history = findingByCheck(findings, "VER_001");
  const actions = findingByCheck(findings, "ACT_001");
  const providers = findingByCheck(findings, "ACT_004");
  if (!verification && !actions) return null; // an AUDIT-1 audit

  const links = Array.isArray(providers?.evidence?.values?.links)
    ? (providers?.evidence?.values?.links as Array<Record<string, unknown>>)
    : [];
  const without = asStrings(actions?.evidence?.values?.actions_without_links);

  return (
    <Section id="gmb-audit-verification" title="Verification and booking links" subtitle="Read from Google. Sendlo never changes them or opens your links.">
      <ul className="divide-y divide-border">
        <StatusRow icon={ShieldCheck} label="Verification" finding={verification} />
        {compliance?.outcome === "FAIL" && <StatusRow icon={ShieldCheck} label="Guidelines" finding={compliance} />}
        {history?.outcome === "OBSERVED" && (
          <li className="py-2 pl-6.5 text-xs text-muted-foreground">
            {history.evidence?.detail ?? "Verification history recorded"}
          </li>
        )}
        <StatusRow icon={CalendarCheck} label="Booking & ordering links" finding={actions} />
      </ul>
      {without.length > 0 && (
        <p className="mt-1 text-xs">
          <span className="font-medium">No link yet for: </span>
          {without.join(", ")}
        </p>
      )}
      {links.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs">
          {links.map((l, i) => (
            <li key={i} className={cn("flex flex-wrap items-center gap-x-2 rounded-lg bg-secondary/50 px-2.5 py-1.5")}>
              <span className="font-medium capitalize">{String(l.action ?? "")}</span>
              <span className="text-muted-foreground">{typeof l.site === "string" ? l.site : "Unknown website"}</span>
              <span className="text-muted-foreground">· added by {String(l.provider ?? "unknown")}</span>
              {l.preferred === true && <span className="text-muted-foreground">· your preferred link</span>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
