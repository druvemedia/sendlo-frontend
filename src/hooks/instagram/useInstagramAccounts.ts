"use client";

import { useQuery } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

export function useInstagramAccounts() {
  return useQuery({
    queryKey: qk.instagramAccounts,
    queryFn: instagram.listAccounts,
    staleTime: 30_000,
  });
}
