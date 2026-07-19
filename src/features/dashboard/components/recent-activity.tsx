"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircle, KeyRound, Zap, WifiOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { dashboardService } from "@/services/dashboard.service";
import { timeAgo } from "@/lib/format";
import type { RecentActivityItem } from "@/types/dashboard";

const ICONS: Record<RecentActivityItem["type"], typeof MessageCircle> = {
  message_sent: MessageCircle,
  keyword_matched: KeyRound,
  automation_triggered: Zap,
  account_disconnected: WifiOff,
};

export function RecentActivity() {
  const { data: activity, isLoading } = useQuery({
    queryKey: ["dashboard-activity"],
    queryFn: dashboardService.getRecentActivity,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {isLoading &&
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}

        {!isLoading && activity?.length === 0 && (
          <EmptyState
            icon={Zap}
            title="No activity yet"
            description="Once your automations start triggering, you'll see it here in real time."
          />
        )}

        {activity?.map((item) => {
          const Icon = ICONS[item.type];
          return (
            <div key={item.id} className="flex items-start gap-3 rounded-lg px-1 py-2.5 hover:bg-accent/40">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent">
                <Icon className="size-4 text-accent-foreground" strokeWidth={1.75} />
              </div>
              <div className="flex flex-1 flex-col">
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(item.timestamp)}</span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
