"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notification.markAllRead(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.notificationUnreadCount });
      qc.invalidateQueries({ queryKey: ["notifications", "list"] });
    },
  });
}
