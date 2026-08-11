"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Period } from "@/types/analytics";
import { trackEvent } from "@/lib/analytics-events";
import { PeriodSelector } from "@/components/analytics/period-selector";
import { FreshnessBanner } from "@/components/analytics/freshness-banner";
import { AnalyticsOverviewPanel } from "@/components/analytics/analytics-overview-panel";
import { AnalyticsMessagingPanel } from "@/components/analytics/analytics-messaging-panel";
import { AnalyticsEngagementPanel } from "@/components/analytics/analytics-engagement-panel";
import { AnalyticsAutomationPanel } from "@/components/analytics/analytics-automation-panel";
import { AnalyticsFollowersPanel } from "@/components/analytics/analytics-followers-panel";
import { AnalyticsContentPanel } from "@/components/analytics/analytics-content-panel";
import { AnalyticsConversionsPanel } from "@/components/analytics/analytics-conversions-panel";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "messaging", label: "Messaging" },
  { id: "engagement", label: "Engagement" },
  { id: "automation", label: "Automation" },
  { id: "followers", label: "Followers" },
  { id: "content", label: "Content" },
  { id: "conversions", label: "Conversions" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [period, setPeriod] = useState<Period>("last_7_days");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    trackEvent("analytics_page_opened");
  }, []);

  function handlePeriodChange(next: Period) {
    setPeriod(next);
    trackEvent("filter_used", { filter: "period", value: next });
  }

  // Custom needs both dates before any panel should fetch.
  const readyForFetch = period !== "custom" || (dateFrom && dateTo);

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-16 sm:px-7">
      <p className="pt-5 text-[11.5px] text-muted-foreground">Analytics</p>
      <h1 className="mt-1.5 text-[22px] font-semibold tracking-tight">Analytics Dashboard</h1>
      <p className="mt-1 text-[13px] text-muted-foreground">
        How your automations are performing — messages, engagement, and growth.
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <PeriodSelector
          period={period}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onPeriodChange={handlePeriodChange}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
        />
      </div>

      <div className="mt-4">
        <FreshnessBanner />
      </div>

      <nav className="mt-5 flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors",
              activeTab === tab.id
                ? "border-transparent bg-accent text-primary"
                : "border-border bg-card text-muted-foreground hover:bg-secondary"
            )}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="mt-5">
        {!readyForFetch ? (
          <p className="rounded-xl border border-dashed border-border p-5 text-center text-[13px] text-muted-foreground">
            Pick a start and end date to see this range.
          </p>
        ) : (
          <>
            {activeTab === "overview" && <AnalyticsOverviewPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
            {activeTab === "messaging" && <AnalyticsMessagingPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
            {activeTab === "engagement" && <AnalyticsEngagementPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
            {activeTab === "automation" && <AnalyticsAutomationPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
            {activeTab === "followers" && <AnalyticsFollowersPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
            {activeTab === "content" && <AnalyticsContentPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
            {activeTab === "conversions" && <AnalyticsConversionsPanel period={period} dateFrom={dateFrom} dateTo={dateTo} />}
          </>
        )}
      </div>
    </div>
  );
}
