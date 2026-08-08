"use client";

import { useQuery } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";

/** A 404 here means "no workflow published yet" — the automation still runs on its legacy
 * message_template. Not an error state, so it isn't retried and callers should treat `isError`
 * with a 404 status as "legacy only", not a failure to show. */
export function useWorkflow(automationId: string | undefined) {
  return useQuery({
    queryKey: qk.automationWorkflow(automationId ?? ""),
    queryFn: () => automation.getWorkflow(automationId!),
    enabled: Boolean(automationId),
    retry: (count, err) => (err as ApiError).status !== 404 && count < 1,
  });
}
