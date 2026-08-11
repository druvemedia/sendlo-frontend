"use client";

import { Period } from "@/types/analytics";

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_7_days", label: "Last 7 days" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "custom", label: "Custom range" },
];

interface PeriodSelectorProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
  onPeriodChange: (period: Period) => void;
  onDateFromChange: (date: string) => void;
  onDateToChange: (date: string) => void;
}

export function PeriodSelector({ period, dateFrom, dateTo, onPeriodChange, onDateFromChange, onDateToChange }: PeriodSelectorProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <select
        value={period}
        onChange={(e) => onPeriodChange(e.target.value as Period)}
        aria-label="Date range"
        className="h-10 rounded-xl border border-input bg-transparent px-3 text-[13.5px] font-medium outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {PERIOD_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {period === "custom" && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            aria-label="Start date"
            max={dateTo || undefined}
            className="h-10 rounded-xl border border-input bg-transparent px-2.5 text-[13px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <span className="text-muted-foreground">–</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            aria-label="End date"
            min={dateFrom || undefined}
            className="h-10 rounded-xl border border-input bg-transparent px-2.5 text-[13px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
      )}
    </div>
  );
}
