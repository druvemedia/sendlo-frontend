"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useMarkNotificationRead } from "@/hooks/notification/useMarkNotificationRead";
import { safeInAppPath } from "@/lib/notifications";
import type { InAppNotification } from "@/types/notification";

/**
 * Opening a notification: mark it read FIRST, then navigate inside the app (`router.push`, no page reload). The old
 * dropdown used a plain `<a href>`, whose full page load could cancel the read request, so the notification stayed
 * unread. If marking fails (offline, server error), the owner still gets where they clicked; it stays unread and the
 * next poll shows it so.
 */
export function useOpenNotification() {
  const router = useRouter();
  const markRead = useMarkNotificationRead();
  const [openingId, setOpeningId] = useState<string | null>(null);

  const open = useCallback(
    async (n: InAppNotification, beforeNavigate?: () => void) => {
      setOpeningId(n.id);
      try {
        if (!n.is_read) {
          try {
            await markRead.mutateAsync(n.id);
          } catch {
            // Navigation must not depend on it; see above.
          }
        }
        const target = safeInAppPath(n.action_url);
        beforeNavigate?.();
        if (target) router.push(target);
      } finally {
        setOpeningId(null);
      }
    },
    [markRead, router],
  );

  return { open, openingId };
}
