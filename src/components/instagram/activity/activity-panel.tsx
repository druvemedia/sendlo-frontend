"use client";

import { format } from "date-fns";
import { ActivityTimeline, ActivityGroup } from "@/components/shared/activity-timeline";
import { InstagramAccount } from "@/types/instagram";

interface ActivityPanelProps {
  account?: InstagramAccount;
}

export function ActivityPanel({ account }: ActivityPanelProps) {
  const todayItems: { time: string; text: string }[] = [];
  if (account?.profile_refreshed_at) {
    todayItems.push({ time: format(new Date(account.profile_refreshed_at), "h:mm a"), text: "Profile synced" });
  }
  if (account?.created_at) {
    todayItems.push({ time: format(new Date(account.created_at), "MMM d"), text: "Instagram connected" });
  }

  const groups: ActivityGroup[] = [
    ...(todayItems.length > 0 ? [{ label: "Today", tone: "today" as const, items: todayItems }] : []),
    {
      label: "Coming next",
      tone: "next",
      items: [
        { time: "—", text: "Reply sent" },
        { time: "—", text: "Comment received" },
        { time: "—", text: "DM received" },
      ],
    },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-[15px] font-semibold tracking-tight">Activity</p>
      <p className="mt-0.5 text-xs text-muted-foreground">A running history of what&apos;s happened on this account.</p>
      <div className="mt-2">
        <ActivityTimeline groups={groups} />
      </div>
    </div>
  );
}
