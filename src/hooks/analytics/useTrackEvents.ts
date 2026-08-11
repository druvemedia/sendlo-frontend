"use client";

import { useMutation } from "@tanstack/react-query";
import { analytics } from "@/api/analytics";
import { ClientEventBatchIn } from "@/types/analytics";

export function useTrackEvents() {
  return useMutation({
    mutationFn: (input: ClientEventBatchIn) => analytics.trackEvents(input),
    retry: false,
  });
}
