"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { NotificationItem } from "@/components/notifications/notification-item";
import { useOpenNotification } from "@/components/notifications/use-open-notification";
import { useMarkAllNotificationsRead } from "@/hooks/notification/useMarkAllNotificationsRead";
import { useNotificationList, useRefreshListsWhenUnreadGrows } from "@/hooks/notification/useNotificationList";
import { useUnreadCount } from "@/hooks/notification/useUnreadCount";
import { badgeCount } from "@/lib/notifications";

/** How many of the latest notifications the dropdown shows; the inbox has the rest. */
export const DROPDOWN_SIZE = 10;

/**
 * The topbar bell. The unread count is polled every 30 s (`useUnreadCount`, unchanged); the list itself is fetched
 * only while the dropdown is open. A rise in the count refreshes any open list (`useRefreshListsWhenUnreadGrows`).
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data: unread, isError: countFailed } = useUnreadCount();
  // `?? 0`: tolerate any older or partial answer.
  const unreadCount = typeof unread?.unread_count === "number" ? unread.unread_count : 0;
  useRefreshListsWhenUnreadGrows(unread ? unreadCount : undefined);

  const list = useNotificationList({ page: 1, pageSize: DROPDOWN_SIZE }, open);
  const markAll = useMarkAllNotificationsRead();
  const { open: openNotification, openingId } = useOpenNotification();
  const items = list.data?.items ?? [];

  return (
    <>
      <Popover open={open} onOpenChange={(next) => setOpen(next)}>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              className="relative"
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : countFailed && !unread
                    ? "Notifications, unread count unavailable"
                    : "Notifications"
              }
            />
          }
        >
          <Bell className="size-4" aria-hidden />
          {unreadCount > 0 && (
            <span
              aria-hidden
              data-testid="notification-badge"
              className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9.5px] font-bold text-white"
            >
              {badgeCount(unreadCount)}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] gap-0 p-0">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
            <PopoverTitle className="text-[13px]">Notifications</PopoverTitle>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAll.isPending}
                onClick={() => markAll.mutate()}
                className="min-h-8 rounded px-1 text-[11.5px] font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                Mark all read
              </button>
            )}
          </div>
          {markAll.isError && (
            <p role="alert" className="border-b border-border px-3.5 py-2 text-[11.5px] text-destructive">
              We couldn&apos;t mark your notifications as read. Please try again.
            </p>
          )}
          <div className="max-h-[min(24rem,60vh)] overflow-y-auto overscroll-contain">
            {list.isPending ? (
              <div className="flex justify-center p-4" role="status" aria-label="Loading notifications">
                <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
              </div>
            ) : list.isError ? (
              <div className="flex flex-col items-start gap-2 p-4" role="alert">
                <PopoverDescription>We couldn&apos;t load your notifications.</PopoverDescription>
                <button
                  type="button"
                  onClick={() => list.refetch()}
                  className="min-h-8 rounded px-1 text-[12px] font-medium text-foreground underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-4">
                <PopoverDescription>We&apos;ll let you know when something needs your attention.</PopoverDescription>
              </div>
            ) : (
              <ul aria-label="Latest notifications">
                {items.map((n) => (
                  <NotificationItem
                    key={n.id}
                    notification={n}
                    compact
                    opening={openingId === n.id}
                    onOpen={(item) => openNotification(item, () => setOpen(false))}
                  />
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-border p-1.5">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="flex min-h-9 items-center justify-center rounded-md text-[12px] font-medium text-foreground hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              View all notifications
            </Link>
          </div>
        </PopoverContent>
      </Popover>
      {/* Announces a change in the count to screen readers (the badge itself is hidden from them). */}
      <span className="sr-only" aria-live="polite" data-testid="notification-announcer">
        {unread ? (unreadCount > 0 ? `${unreadCount} unread notifications` : "No unread notifications") : ""}
      </span>
    </>
  );
}
