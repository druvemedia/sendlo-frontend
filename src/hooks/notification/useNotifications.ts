"use client";

import { useQuery } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";

export function useNotifications(page: number, pageSize = 25) {
  return useQuery({
    queryKey: qk.notifications(page),
    queryFn: () => notification.list(page, pageSize),
  });
}
