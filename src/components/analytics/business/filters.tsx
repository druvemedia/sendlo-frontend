"use client";

import { format } from "date-fns";
import { CalendarRange, GitCompareArrows, MapPin } from "lucide-react";
import type { ComponentType, SelectHTMLAttributes } from "react";
import { PERIOD_LABELS, rangeProblem } from "@/lib/businessAnalytics";
import { cn } from "@/lib/utils";
import { BUSINESS_PERIODS, type AnalyticsLocation, type AnalyticsRange, type BusinessPeriod } from "@/types/businessAnalytics";
import type { DashboardChange } from "./use-dashboard-params";

const FIELD =
  "h-10 w-full rounded-xl border border-input bg-card text-[13.5px] font-medium outline-none transition-colors hover:border-ring/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

function FilterSelect({
  icon: Icon,
  label,
  className,
  children,
  ...props
}: { icon: ComponentType<{ className?: string }>; label: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <select aria-label={label} className={cn(FIELD, "truncate pl-9 pr-3")} {...props}>
        {children}
      </select>
    </div>
  );
}

/** One row above everything it applies to: which location, which dates, compared with what. */
export function DashboardFilters({
  locations,
  location,
  range,
  onChange,
}: {
  locations: AnalyticsLocation[];
  location: string | undefined;
  range: AnalyticsRange;
  onChange: (next: DashboardChange) => void;
}) {
  const today = format(new Date(), "yyyy-MM-dd");
  const problem = rangeProblem(range, today);
  return (
    <div role="group" aria-label="Filters" className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {locations.length > 0 && (
          <FilterSelect
            icon={MapPin}
            label="Location"
            className="col-span-2 sm:w-64"
            value={location ?? ""}
            onChange={(e) => onChange({ location: e.target.value || null })}
          >
            {locations.length > 1 && <option value="">All locations ({locations.length})</option>}
            {locations.length === 1 && <option value="">{locations[0].name ?? "Unnamed location"}</option>}
            {locations.length > 1 &&
              locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name ?? "Unnamed location"}
                </option>
              ))}
          </FilterSelect>
        )}
        <FilterSelect
          icon={CalendarRange}
          label="Dates"
          className="sm:w-44"
          value={range.period}
          onChange={(e) => onChange({ period: e.target.value as BusinessPeriod })}
        >
          {BUSINESS_PERIODS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_LABELS[p]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          icon={GitCompareArrows}
          label="Compare with"
          className="sm:w-52"
          value={range.compare}
          onChange={(e) => onChange({ compare: e.target.value as AnalyticsRange["compare"] })}
        >
          <option value="previous">Period before</option>
          <option value="year">Same dates last year</option>
        </FilterSelect>
      </div>
      {range.period === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Start date"
            max={range.dateTo ?? today}
            value={range.dateFrom ?? ""}
            onChange={(e) => onChange({ from: e.target.value })}
            className={cn(FIELD, "w-40 px-3")}
          />
          <span className="text-[13px] text-muted-foreground">to</span>
          <input
            type="date"
            aria-label="End date"
            min={range.dateFrom}
            max={today}
            value={range.dateTo ?? ""}
            onChange={(e) => onChange({ to: e.target.value })}
            className={cn(FIELD, "w-40 px-3")}
          />
          {problem && (
            <p role="alert" className="text-[12.5px] text-muted-foreground">
              {problem}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
