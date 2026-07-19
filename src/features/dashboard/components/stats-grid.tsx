"use client";

import { useQuery } from "@tanstack/react-query";
import { Camera as InstagramIcon, Send, MessageCircle, Target, UserPlus, MousePointerClick } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardService } from "@/services/dashboard.service";

const ICONS: Record<string, typeof Send> = {
  accounts: InstagramIcon,
  messages_today: Send,
  comments_triggered: MessageCircle,
  conversion_rate: Target,
  followers_gained: UserPlus,
  clicks: MousePointerClick,
};

export function StatsGrid() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: dashboardService.getStats,
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {stats?.map((stat) => (
        <StatCard
          key={stat.id}
          label={stat.label}
          value={stat.formattedValue}
          delta={stat.delta}
          trend={stat.trend}
          icon={ICONS[stat.id]}
        />
      ))}
    </div>
  );
}
