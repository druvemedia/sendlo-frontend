"use client";

import { formatDistanceToNow } from "date-fns";
import { Check, Loader2 } from "lucide-react";
import { CATEGORY_META, FALLBACK_ICON, categoryOf } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import type { InAppNotification } from "@/types/notification";

function timeAgo(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNow(date, { addSuffix: true });
}

/**
 * One notification row, shared by the bell's dropdown (`compact`) and the inbox. The row itself is one button
 * (opens the notification: marks it read, then follows its link); "Mark as read" is a separate button beside it,
 * never nested inside it. Title and body are plain text from the backend, rendered as text.
 */
export function NotificationItem({
  notification: n,
  onOpen,
  onMarkRead,
  opening = false,
  markingRead = false,
  compact = false,
}: {
  notification: InAppNotification;
  onOpen: (n: InAppNotification) => void;
  onMarkRead?: (n: InAppNotification) => void;
  opening?: boolean;
  markingRead?: boolean;
  compact?: boolean;
}) {
  const category = categoryOf(n);
  const meta = category ? CATEGORY_META[category] : null;
  const Icon = meta?.icon ?? FALLBACK_ICON;
  const when = timeAgo(n.created_at);

  return (
    <li
      className={cn(
        "flex items-start gap-1 border-b border-border/60 last:border-b-0",
        !n.is_read && "bg-accent/40",
      )}
      data-testid="notification-item"
      data-read={n.is_read ? "true" : "false"}
    >
      <button
        type="button"
        onClick={() => onOpen(n)}
        aria-busy={opening}
        className={cn(
          "flex min-w-0 flex-1 items-start gap-2.5 text-left outline-none transition-colors hover:bg-secondary/50 focus-visible:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring/50",
          compact ? "min-h-11 px-3.5 py-2.5" : "min-h-14 rounded-lg px-3 py-3",
        )}
      >
        <span
          className={cn(
            "mt-0.5 flex shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground",
            compact ? "size-7" : "size-8",
          )}
        >
          {opening ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-1.5">
            {!n.is_read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />}
            <span className={cn("break-words font-semibold", compact ? "text-[12.5px]" : "text-[13.5px]")}>
              {!n.is_read && <span className="sr-only">Unread: </span>}
              {n.title}
            </span>
          </span>
          <span
            className={cn(
              "mt-0.5 block break-words leading-relaxed text-muted-foreground",
              compact ? "line-clamp-2 text-[11.5px]" : "text-[12.5px]",
            )}
          >
            {n.body}
          </span>
          <span className={cn("mt-1 block text-muted-foreground", compact ? "text-[10.5px]" : "text-[11.5px]")}>
            {meta ? `${meta.label} · ` : ""}
            {when && <time dateTime={n.created_at}>{when}</time>}
          </span>
        </span>
      </button>
      {onMarkRead && !n.is_read && (
        <button
          type="button"
          onClick={() => onMarkRead(n)}
          disabled={markingRead}
          aria-label={`Mark "${n.title}" as read`}
          title="Mark as read"
          className="m-1.5 flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
        >
          {markingRead ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
        </button>
      )}
    </li>
  );
}
