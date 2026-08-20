"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";
import { NotificationPreferencesUpdateInput } from "@/types/notification";

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NotificationPreferencesUpdateInput) => notification.updatePreferences(input),
    onSuccess: (data) => {
      qc.setQueryData(qk.notificationPreferences, data);
    },
  });
}
