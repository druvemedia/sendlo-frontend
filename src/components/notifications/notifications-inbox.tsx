"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BellOff, CheckCheck, Loader2, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/shared/error-banner";
import { Pagination } from "@/components/gmb/pagination";
import { NotificationItem } from "@/components/notifications/notification-item";
import { useNotificationParams, type NotificationTab } from "@/components/notifications/use-notification-params";
import { useOpenNotification } from "@/components/notifications/use-open-notification";
import { useMarkAllNotificationsRead } from "@/hooks/notification/useMarkAllNotificationsRead";
import { useMarkNotificationRead } from "@/hooks/notification/useMarkNotificationRead";
import { useNotificationList } from "@/hooks/notification/useNotificationList";
import { useUnreadCount } from "@/hooks/notification/useUnreadCount";
import { CATEGORY_META, NOTIFICATION_CATEGORIES, filtersSupported } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import type { NotificationCategory } from "@/types/notification";

export const INBOX_PAGE_SIZE = 20;

const TABS: { value: NotificationTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
];

function chipClass(active: boolean) {
  return cn(
    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
    active
      ? "border-foreground bg-foreground text-background"
      : "border-border bg-card text-foreground hover:bg-secondary",
  );
}

function emptyMessage(tab: NotificationTab, category: NotificationCategory | undefined) {
  const group = category ? CATEGORY_META[category].label.toLowerCase() : null;
  if (tab === "unread") return group ? `No unread ${group} notifications. You're all caught up.` : "You're all caught up.";
  return group ? `No ${group} notifications yet.` : "No notifications yet. We'll let you know when something needs your attention.";
}

/**
 * `/notifications`: the signed-in user's full in-app inbox. All / Unread and the four category groups are backend
 * filters (`unread_only`, `category`), offered only when the backend has them (`filtersSupported`); with an older
 * backend the page shows every notification, unfiltered. Pages come from the backend's filtered `total`.
 */
export function NotificationsInbox() {
  const { tab: requestedTab, category: requestedCategory, page, buildHref, go } = useNotificationParams();
  const unread = useUnreadCount();
  // Without a count there is nothing to tell an older backend by: keep the filters in the address (the current
  // backend has them) instead of quietly showing every notification under an "Unread" link.
  const countFailed = unread.isError && !unread.data;
  const supported = countFailed || filtersSupported(unread.data);
  const tab: NotificationTab = supported ? requestedTab : "all";
  const category = supported ? requestedCategory : undefined;
  const unreadCount = typeof unread.data?.unread_count === "number" ? unread.data.unread_count : 0;

  // Wait for the unread count first: it says which filters the backend applies.
  const list = useNotificationList(
    { page, pageSize: INBOX_PAGE_SIZE, category, unreadOnly: tab === "unread" },
    !unread.isPending,
  );
  const markAll = useMarkAllNotificationsRead();
  const markOne = useMarkNotificationRead();
  const { open: openNotification, openingId } = useOpenNotification();

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / INBOX_PAGE_SIZE));

  // A page past the end (after reading the last unread ones, or an old link): go to the last page there is.
  useEffect(() => {
    if (list.data && list.data.items.length === 0 && page > 1 && !list.isFetching) go({ page: lastPage });
  }, [list.data, list.isFetching, page, lastPage, go]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground" data-testid="inbox-unread-summary">
            {unread.data
              ? unreadCount > 0
                ? `${unreadCount} unread`
                : "No unread notifications"
              : countFailed
                ? "Unread count unavailable"
                : "\u00a0"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="lg"
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending || (unreadCount === 0 && !countFailed)}
          >
            {markAll.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCheck className="size-4" aria-hidden />}
            Mark all as read
          </Button>
          <Link
            href="/settings?tab=notifications"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Settings className="size-4" aria-hidden />
            Settings
          </Link>
        </div>
      </header>

      {markAll.isError && <ErrorBanner message="We couldn't mark your notifications as read. Please try again." />}
      {markOne.isError && <ErrorBanner message="We couldn't mark that notification as read. Please try again." />}

      {supported && (
        <div className="flex flex-col gap-3">
          <div role="group" aria-label="Show" className="inline-flex w-fit rounded-lg bg-secondary p-0.5">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={tab === t.value}
                onClick={() => go({ tab: t.value })}
                className={cn(
                  "min-h-9 rounded-md px-4 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
                  tab === t.value ? "bg-background font-semibold text-foreground shadow-sm" : "text-secondary-foreground hover:bg-background/60",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!category} onClick={() => go({ category: null })} className={chipClass(!category)}>
              All categories
            </button>
            {NOTIFICATION_CATEGORIES.map((c) => {
              const meta = CATEGORY_META[c];
              const Icon = meta.icon;
              const count = unread.data?.by_category?.[c] ?? 0;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  title={meta.description}
                  onClick={() => go({ category: c })}
                  className={chipClass(category === c)}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {meta.label}
                  {count > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-[10.5px] font-semibold",
                        category === c ? "bg-background/20" : "bg-secondary",
                      )}
                    >
                      {count > 99 ? "99+" : count}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <section aria-label="Notification list" className="rounded-2xl border border-border bg-card p-1.5 sm:p-2">
        {list.isPending ? (
          <div role="status" aria-label="Loading notifications" className="flex flex-col gap-2 p-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : list.isError ? (
          <div className="flex flex-col items-start gap-3 p-3">
            <ErrorBanner message="We couldn't load your notifications." />
            <Button variant="outline" onClick={() => list.refetch()}>
              Try again
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center" data-testid="inbox-empty">
            <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <BellOff className="size-4.5" aria-hidden />
            </span>
            <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">{emptyMessage(tab, category)}</p>
          </div>
        ) : (
          <ul aria-label="Notifications" aria-busy={list.isFetching}>
            {items.map((n) => (
              <NotificationItem
                key={n.id}
                notification={n}
                opening={openingId === n.id}
                markingRead={markOne.isPending && markOne.variables === n.id}
                onOpen={(item) => openNotification(item)}
                onMarkRead={(item) => markOne.mutate(item.id)}
              />
            ))}
          </ul>
        )}
      </section>

      {list.data && total > INBOX_PAGE_SIZE && (
        <Pagination
          label="Notification pages"
          noun="notification"
          page={page}
          pageSize={INBOX_PAGE_SIZE}
          total={total}
          hrefForPage={(p) => buildHref({ page: p })}
          fetching={list.isFetching}
        />
      )}
    </div>
  );
}
