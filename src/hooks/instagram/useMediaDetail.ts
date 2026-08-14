"use client";

import { useQuery } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

export function useMediaDetail(mediaId: string | null) {
  return useQuery({
    queryKey: qk.instagramMediaDetail(mediaId ?? ""),
    queryFn: () => instagram.getMedia(mediaId!),
    enabled: Boolean(mediaId),
  });
}
