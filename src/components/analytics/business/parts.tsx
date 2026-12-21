"use client";

import { AlertTriangle, ArrowDownRight, ArrowUpRight, CircleSlash, Clock, Minus, Plug, RefreshCw, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ButtonLink } from "@/components/reviews/button-link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { changeLabel, changeTone, formatMetric, noteText, periodLabel, SOURCE_LABELS, stateCopy } from "@/lib/businessAnalytics";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import type { AnalyticsMetric, MetricSource, MetricState } from "@/types/businessAnalytics";

/** Who measured the figure. On every card, so Google's and Sendlo's numbers can't be mistaken for each other. */
export function SourceTag({ source }: { source: MetricSource }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-border px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
      <span className="sr-only">Source: </span>
      {SOURCE_LABELS[source]}
    </span>
  );
}

export function ChangeBadge({ metric, lowerIsBetter }: { metric: AnalyticsMetric; lowerIsBetter?: boolean }) {
  const label = changeLabel(metric);
  if (!label) return null;
  const moved = metric.change_state === "up" || metric.change_state === "down";
  const tone = changeTone(metric, lowerIsBetter);
  const Icon =
    metric.change_state === "up" ? ArrowUpRight : metric.change_state === "down" ? ArrowDownRight : metric.change_state === "new" ? Sparkles : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap",
        tone === "good" && "bg-success/15 text-emerald-800 dark:text-success",
        tone === "bad" && "bg-destructive/10 text-red-700 dark:text-destructive",
        tone === "neutral" && "bg-secondary text-foreground/70",
      )}
    >
      {metric.change_state !== "not_enough_history" && <Icon className="size-3" aria-hidden="true" />}
      {moved && <span className="sr-only">{metric.change_state === "up" ? "Up " : "Down "}</span>}
      {label}
    </span>
  );
}

const STATE_ICONS: Record<MetricState, typeof Clock> = {
  ok: CircleSlash,
  partial: CircleSlash,
  not_reported: CircleSlash,
  not_connected: Plug,
  reconnect_required: RefreshCw,
  not_synced_yet: Clock,
  unavailable: CircleSlash,
};

function NoValue({ metric, compact }: { metric: AnalyticsMetric; compact?: boolean }) {
  const copy = stateCopy(metric.state, metric.source);
  const Icon = STATE_ICONS[metric.state];
  return (
    <div className={cn("flex items-start gap-2", compact ? "mt-2" : "mt-3")}>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="min-w-0 text-[12.5px] leading-snug">
        <span className="font-medium">{copy.title}</span>
        <span className="block text-muted-foreground">{copy.detail}</span>
      </p>
    </div>
  );
}

export function Card({ className, children, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5", className)} {...props}>
      {children}
    </section>
  );
}

export function CardHeader({ title, detail, source, action }: { title: string; detail?: ReactNode; source?: MetricSource; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold tracking-tight">{title}</h3>
        {detail && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{detail}</p>}
      </div>
      <div className="flex items-center gap-3">
        {action}
        {source && <SourceTag source={source} />}
      </div>
    </div>
  );
}

/** What the card is about and who measured it. The tag moves below a name that needs the whole width of a small phone. */
export function MetricHeading({ label, source, large }: { label: string; source: MetricSource; large?: boolean }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
      <h3 className={cn("min-w-min flex-1 basis-0 font-medium text-muted-foreground", large ? "text-[13.5px]" : "text-[12.5px]")}>{label}</h3>
      <SourceTag source={source} />
    </div>
  );
}

export interface MetricCardProps {
  label: string;
  metric: AnalyticsMetric;
  /** The two leading cards of a page. */
  size?: "large" | "normal";
  lowerIsBetter?: boolean;
  /** A second line under the figures, e.g. what the total consists of. */
  children?: ReactNode;
  hint?: ReactNode;
  /** The remarks stand once below the group (`MetricNotes`) instead of on every card. */
  notesBelow?: boolean;
}

const INCOMPLETE = "some days or locations are missing";

/** One figure with its comparison, its dates, and who measured it. Without a figure: the reason, never a 0. */
export function MetricCard({ label, metric, size = "normal", lowerIsBetter, children, hint, notesBelow }: MetricCardProps) {
  const large = size === "large";
  const note = noteText(metric);
  const hasValue = metric.current !== null;
  return (
    <Card aria-label={label} className={cn("flex h-full flex-col", !large && "p-4 sm:p-4")}>
      <MetricHeading label={label} source={metric.source} large={large} />
      {hasValue ? (
        <>
          <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", large ? "mt-2" : "mt-1.5")}>
            <p className={cn("font-semibold tracking-tight", large ? "text-[34px] leading-none sm:text-[40px]" : "text-[24px] leading-tight")}>
              {formatMetric(metric.current, metric.unit)}
            </p>
            <ChangeBadge metric={metric} lowerIsBetter={lowerIsBetter} />
          </div>
          <p className="mt-1.5 text-[12px] text-muted-foreground">
            {metric.previous !== null && metric.compared
              ? `${formatMetric(metric.previous, metric.unit)} in ${periodLabel(metric.compared)}`
              : metric.period
                ? periodLabel(metric.period)
                : null}
          </p>
          {metric.state === "partial" && !notesBelow && (
            <p className="mt-1 text-[12px] text-muted-foreground">Incomplete: {INCOMPLETE}.</p>
          )}
          {note && large && !notesBelow && <p className="mt-1 text-[12px] text-muted-foreground">{note}</p>}
        </>
      ) : (
        <NoValue metric={metric} compact={!large} />
      )}
      {hint && <p className="mt-1 text-[12px] text-muted-foreground">{hint}</p>}
      {children}
    </Card>
  );
}

/** The remarks that belong to a group of cards, said once. */
export function MetricNotes({ items }: { items: Array<{ label: string; metric: AnalyticsMetric }> }) {
  const known = items.filter(({ metric }) => metric.current !== null);
  const partial = known.filter(({ metric }) => metric.state === "partial");
  const note = known.length ? noteText(known[0].metric) : null;
  if (!partial.length && !note) return null;
  return (
    <p className="mt-2 text-[12px] text-muted-foreground">
      {[
        partial.length === known.length && partial.length > 0 ? `Incomplete: ${INCOMPLETE}.` : null,
        partial.length > 0 && partial.length < known.length ? `${partial.map((p) => p.label).join(", ")}: incomplete, ${INCOMPLETE}.` : null,
        note,
      ]
        .filter(Boolean)
        .join(" ")}
    </p>
  );
}

/** Parts of a total in one row. A part Google doesn't report says so instead of showing 0. */
export function MetricParts({ parts }: { parts: Array<{ label: string; metric: AnalyticsMetric }> }) {
  return (
    <dl className="mt-auto grid grid-cols-3 gap-2 pt-4">
      {parts.map(({ label, metric }) => (
        <div key={label} className="min-w-0 rounded-xl bg-secondary/70 px-2.5 py-2">
          <dt className="truncate text-[11.5px] text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 text-[15px] font-semibold">{formatMetric(metric.current, metric.unit)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SectionSkeleton({ cards = 4, chart = true }: { cards?: number; chart?: boolean }) {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: cards }, (_, i) => (
          <Skeleton key={i} className="h-[108px] rounded-2xl" />
        ))}
      </div>
      {chart && <Skeleton className="h-[300px] rounded-2xl" />}
    </div>
  );
}

export function Notice({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: "info" | "attention";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = tone === "attention" ? AlertTriangle : Clock;
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
        tone === "attention" ? "border-warning/50 bg-warning/10" : "border-border bg-secondary/50",
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 text-[13px]">
          <p className="font-semibold">{title}</p>
          {children && <div className="mt-0.5 text-foreground/80">{children}</div>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, children, href, cta }: { title: string; children: ReactNode; href?: string; cta?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center">
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-muted-foreground">{children}</p>
      {href && cta && (
        <ButtonLink href={href} variant="default" className="mt-4">
          {cta}
        </ButtonLink>
      )}
    </div>
  );
}

/** Loading, failed or there. Sections load on their own, so a slow or broken service never blanks the others. */
export function QuerySection<T>({
  query,
  skeleton = <SectionSkeleton />,
  label,
  children,
}: {
  query: UseQueryResult<T>;
  skeleton?: ReactNode;
  label: string;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) {
    return (
      <div aria-busy={query.isPlaceholderData} className={cn("transition-opacity", query.isPlaceholderData && "opacity-50")}>
        {children(query.data)}
        {query.isError && (
          <p role="status" className="mt-2 text-[12.5px] text-muted-foreground">
            {label} couldn&rsquo;t be refreshed just now. These are the last ones loaded.
          </p>
        )}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div role="alert" className="rounded-2xl border border-border bg-card p-5">
        <p className="text-[14px] font-semibold">{label} couldn&rsquo;t be loaded</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {query.error instanceof ApiError ? getDisplayMessage(query.error) : "Something went wrong. Please try again."}
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return <>{skeleton}</>;
}
