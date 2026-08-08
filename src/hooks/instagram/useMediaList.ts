"use client";

import { useQuery } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

export function useMediaList(accountId: string | undefined, { limit = 25, offset = 0 } = {}) {
  return useQuery({
    queryKey: qk.instagramMedia(accountId ?? "", offset),
    queryFn: () => instagram.listMedia(accountId!, { limit, offset }),
    enabled: Boolean(accountId),
    staleTime: 30_000,
  });
}
