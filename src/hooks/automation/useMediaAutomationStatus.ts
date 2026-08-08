"use client";

import { useQuery } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";

/** Bulk "does this post already have a rule" lookup — call once per visible media grid, never per card. */
export function useMediaAutomationStatus(mediaIds: string[]) {
  return useQuery({
    queryKey: qk.automationMediaStatus(mediaIds),
    queryFn: () => automation.getMediaStatus(mediaIds),
    enabled: mediaIds.length > 0,
    staleTime: 30_000,
  });
}
