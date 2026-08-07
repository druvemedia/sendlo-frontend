"use client";

import { useQuery } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

export function useAutomations() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.automations,
    queryFn: automation.list,
    staleTime: 30_000,
    enabled: status === "authenticated",
  });
}
