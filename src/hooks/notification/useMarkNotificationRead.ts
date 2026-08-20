"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notification.markRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.notificationUnreadCount });
      qc.invalidateQueries({ queryKey: ["notifications", "list"] });
    },
  });
}
