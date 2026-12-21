"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BUSINESS_PERIODS, type AnalyticsRange, type BusinessPeriod } from "@/types/businessAnalytics";

export const DASHBOARD_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "google", label: "Google profile" },
  { id: "reviews", label: "Reviews" },
  { id: "posts", label: "Posts" },
  { id: "qr", label: "QR campaigns" },
  { id: "engagement", label: "Engagement" },
  { id: "automation", label: "Automation" },
  { id: "compare", label: "Compare" },
] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number]["id"];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface DashboardChange {
  section?: DashboardSection;
  period?: BusinessPeriod;
  from?: string;
  to?: string;
  compare?: AnalyticsRange["compare"];
  /** null: all locations. */
  location?: string | null;
}

/** The filters live in the URL, so a view can be bookmarked, shared with a colleague and survives a reload. */
export function useDashboardParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const section = DASHBOARD_SECTIONS.find((s) => s.id === params.get("section"))?.id ?? "overview";
  const location = params.get("location") || undefined;
  const range = useMemo<AnalyticsRange>(() => {
    const date = (key: string) => {
      const value = params.get(key);
      return value && ISO_DATE.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;
    };
    return {
      period: BUSINESS_PERIODS.find((p) => p === params.get("period")) ?? "last_30_days",
      compare: params.get("compare") === "year" ? "year" : "previous",
      dateFrom: date("from"),
      dateTo: date("to"),
    };
  }, [params]);

  const buildHref = useCallback(
    (next: DashboardChange) => {
      const sp = new URLSearchParams(params.toString());
      const set = (key: string, value: string | null | undefined) => {
        if (value === undefined) return;
        if (value) sp.set(key, value);
        else sp.delete(key);
      };
      set("section", next.section);
      set("period", next.period);
      set("compare", next.compare);
      set("location", next.location);
      set("from", next.from);
      set("to", next.to);
      if (next.period && next.period !== "custom") {
        sp.delete("from");
        sp.delete("to");
      }
      const qs = sp.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [params, pathname],
  );

  const go = useCallback((next: DashboardChange) => router.replace(buildHref(next), { scroll: false }), [buildHref, router]);

  return { section, location, range, buildHref, go };
}
