"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { isNotificationCategory } from "@/lib/notifications";
import type { NotificationCategory } from "@/types/notification";

export type NotificationTab = "all" | "unread";

/**
 * The `/notifications` inbox state lives in the URL (`?tab=unread&category=billing&page=2`), so a link, the back
 * button and a refresh all show the same view. Unknown values fall back to the default (all, every category,
 * page 1); defaults are left out of the URL.
 */
export function useNotificationParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const tab: NotificationTab = params.get("tab") === "unread" ? "unread" : "all";
  const rawCategory = params.get("category");
  const category: NotificationCategory | undefined = isNotificationCategory(rawCategory) ? rawCategory : undefined;
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const buildHref = useCallback(
    (next: Partial<{ tab: NotificationTab; category: NotificationCategory | null; page: number }>) => {
      const sp = new URLSearchParams(params.toString());
      if (next.tab !== undefined) {
        if (next.tab === "all") sp.delete("tab");
        else sp.set("tab", next.tab);
      }
      if (next.category === null) sp.delete("category");
      else if (next.category !== undefined) sp.set("category", next.category);
      if (next.page !== undefined) {
        if (next.page <= 1) sp.delete("page");
        else sp.set("page", String(next.page));
      } else if (next.tab !== undefined || next.category !== undefined) {
        sp.delete("page"); // another filter is another list: page 2 of the old one means nothing
      }
      const qs = sp.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [params, pathname],
  );

  const go = useCallback(
    (next: Parameters<typeof buildHref>[0]) => router.replace(buildHref(next), { scroll: false }),
    [buildHref, router],
  );

  return { tab, category, page, buildHref, go };
}
