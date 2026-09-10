"use client";

import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Search, Plus, Bell, Menu, LogOut, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverTitle,
  PopoverDescription,
} from "@/components/ui/popover";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useMe } from "@/hooks/auth/useMe";
import { useAuth } from "@/providers/AuthProvider";
import { useNotifications } from "@/hooks/notification/useNotifications";
import { useUnreadCount } from "@/hooks/notification/useUnreadCount";
import { useMarkNotificationRead } from "@/hooks/notification/useMarkNotificationRead";
import { useMarkAllNotificationsRead } from "@/hooks/notification/useMarkAllNotificationsRead";
import { cn } from "@/lib/utils";

export function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { data: user } = useMe();
  const { logout } = useAuth();
  const router = useRouter();
  const initial = user?.name?.charAt(0).toUpperCase() ?? "?";

  const { data: unread } = useUnreadCount();
  const { data: notifications, isLoading: notificationsLoading } = useNotifications(1);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const unreadCount = unread?.unread_count ?? 0;

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm sm:px-6">
      {onMenuClick && (
        <Button variant="outline" size="icon" className="lg:hidden" onClick={onMenuClick} aria-label="Open menu">
          <Menu className="size-4" />
        </Button>
      )}

      <Popover>
        <PopoverTrigger
          render={
            <button
              aria-label="Search"
              className="flex h-9 flex-1 max-w-sm items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary"
            />
          }
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Search…</span>
        </PopoverTrigger>
        <PopoverContent align="start">
          <PopoverTitle>Search will be available soon</PopoverTitle>
          <PopoverDescription>
            You&apos;ll be able to search customers, messages, and campaigns from here.
          </PopoverDescription>
        </PopoverContent>
      </Popover>

      <div className="ml-auto flex items-center gap-2">
        <Popover>
          <PopoverTrigger render={<Button variant="outline" size="icon" aria-label="Quick create" />}>
            <Plus className="size-4" />
          </PopoverTrigger>
          <PopoverContent align="end">
            <PopoverTitle>Quick Create will be available soon</PopoverTitle>
            <PopoverDescription>
              You&apos;ll be able to create Auto Replies, campaigns, and more from here.
            </PopoverDescription>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger
            render={<Button variant="outline" size="icon" aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`} className="relative" />}
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9.5px] font-bold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <PopoverTitle className="text-[13px]">Notifications</PopoverTitle>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markAllRead.isPending}
                  onClick={() => markAllRead.mutate()}
                  className="text-[11.5px] font-medium text-primary hover:underline disabled:opacity-50"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notificationsLoading ? (
                <div className="flex justify-center p-4">
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                </div>
              ) : !notifications?.length ? (
                <div className="p-4">
                  <PopoverDescription>We&apos;ll let you know when something needs your attention.</PopoverDescription>
                </div>
              ) : (
                notifications.map((n) => {
                  const row = (
                    <div
                      className={cn(
                        "border-b border-border/60 px-3.5 py-2.5 last:border-b-0 hover:bg-secondary/50",
                        !n.is_read && "bg-accent/40"
                      )}
                    >
                      <div className="flex items-start gap-2">
                        {!n.is_read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />}
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{n.body}</p>
                          <p className="mt-1 text-[10.5px] text-muted-foreground">
                            {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                  return n.action_url ? (
                    <a
                      key={n.id}
                      href={n.action_url}
                      onClick={() => {
                        if (!n.is_read) markRead.mutate(n.id);
                      }}
                      className="block"
                    >
                      {row}
                    </a>
                  ) : (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.is_read) markRead.mutate(n.id);
                      }}
                      className="block w-full text-left"
                    >
                      {row}
                    </button>
                  );
                })
              )}
            </div>
          </PopoverContent>
        </Popover>

        <ThemeToggle />

        <Popover>
          <PopoverTrigger
            render={<button aria-label="Account menu" className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50" />}
          >
            <Avatar>
              <AvatarImage src={user?.avatar_url ?? undefined} alt="" />
              <AvatarFallback>{initial}</AvatarFallback>
            </Avatar>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56">
            <div className="px-1 pb-1">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="size-4" />
              Log out
            </button>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
