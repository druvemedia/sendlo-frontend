"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { preferencesInclude } from "@/lib/notifications";
import { qk } from "@/lib/queryKeys";
import { NotificationPreferencesUpdateInput } from "@/types/notification";

/**
 * Saves preferences. A save counts only when the backend's answer carries the values asked for; anything else is an
 * error. After an error the preferences are read again, because the change may have been stored and only the answer
 * lost.
 */
export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: NotificationPreferencesUpdateInput) => {
      const saved = await notification.updatePreferences(input);
      if (!preferencesInclude(saved, input)) throw new Error("The saved preferences do not match the request");
      return saved;
    },
    // A read that started before the save must not put the old values back afterwards.
    onMutate: () => qc.cancelQueries({ queryKey: qk.notificationPreferences }),
    onSuccess: (saved) => {
      qc.setQueryData(qk.notificationPreferences, saved);
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: qk.notificationPreferences });
    },
  });
}
