"use client";

import { useQuery } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { qk } from "@/lib/queryKeys";

export function useMe() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.me,
    queryFn: auth.getMe,
    enabled: status === "authenticated",
    staleTime: 5 * 60_000,
  });
}
