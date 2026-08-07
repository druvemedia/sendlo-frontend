"use client";

import { useQuery } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

/** staleTime 0 + polls every 4s while disconnected, per docs §13.2/§13.3. */
export function useInstagramStatus() {
  return useQuery({
    queryKey: qk.instagramStatus,
    queryFn: instagram.getStatus,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.connected ? false : 4000),
  });
}
