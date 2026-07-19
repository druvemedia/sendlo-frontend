"use client";

import { Bell, CircleAlert, Camera as InstagramIcon, Sparkles, Clock3 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { notificationsService } from "@/services/notifications.service";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/types/misc";

const ICONS: Record<AppNotification["type"], typeof Bell> = {
  automation_failed: CircleAlert,
  account_disconnected: InstagramIcon,
  plan_expiring: Clock3,
  new_feature: Sparkles,
};

export function NotificationsDropdown() {
  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: notificationsService.list,
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" className="relative" aria-label="Notifications" />
        }
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 flex size-2 rounded-full bg-primary" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <span className="text-sm font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <span className="text-xs text-muted-foreground">{unreadCount} unread</span>
          )}
        </div>
        <div className="flex max-h-80 flex-col overflow-y-auto">
          {notifications.length === 0 && (
            <p className="px-3.5 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          )}
          {notifications.map((n) => {
            const Icon = ICONS[n.type];
            return (
              <div
                key={n.id}
                className={cn(
                  "flex gap-3 border-b border-border/60 px-3.5 py-3 last:border-0",
                  !n.read && "bg-accent/40"
                )}
              >
                <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent">
                  <Icon className="size-4 text-accent-foreground" strokeWidth={1.75} />
                </div>
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-xs text-muted-foreground">{n.description}</p>
                  <p className="text-[11px] text-muted-foreground/70">{timeAgo(n.createdAt)}</p>
                </div>
              </div>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
