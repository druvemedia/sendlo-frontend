"use client";

import { useQuery } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

export function useLoginHistory() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.loginHistory,
    queryFn: auth.getLoginHistory,
    enabled: status === "authenticated",
  });
}
