"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { patchPost } from "@/hooks/gmb/useGmbPosts";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import type { GmbPagedResult, GmbPost, GmbPostRescheduleInput, GmbPostSchedule, GmbPostScheduleInput } from "@/types/gmb";

/**
 * GMB-10F: schedule mutations. Data layer only — no dialog/date-time UI here (see GMB-10H-1's scope).
 *
 * Every one of these endpoints returns a `GmbPostSchedule`, NOT a `GmbPost` (unlike edit/approve/
 * publish) — `useGmbPosts.ts`'s `patchPost()` cannot be handed this response directly. `patchSchedule`
 * below merges it into the post's own `schedule` field instead, in both the detail cache and the
 * matching row of every cached list page (any location — the response carries no `gmb_location_id`, so
 * this scans by queryKey shape rather than assuming the post's own list is already cached).
 */
function patchSchedule(qc: QueryClient, postId: string, schedule: GmbPostSchedule | null) {
  const merge = (post: GmbPost): GmbPost => ({ ...post, schedule });
  qc.setQueryData<GmbPost>(qk.gmbPost(postId), (post) => (post ? merge(post) : post));
  qc.setQueriesData<GmbPagedResult<GmbPost>>(
    { predicate: (q) => q.queryKey[0] === "gmb" && q.queryKey[1] === "locations" && q.queryKey[3] === "posts" },
    (page) => (page ? { ...page, items: page.items.map((p) => (p.id === postId ? merge(p) : p)) } : page),
  );
}

/** 409 reconciliation (contract: edit-vs-publishing, cancel-vs-publishing-already-started, a stale
 * reschedule `version`, …): re-read the whole post once and write it everywhere via the same `patchPost`
 * every other post mutation already uses — this also refreshes every OTHER field a schedule conflict may
 * have moved (e.g. `workflow_status` if a race also touched it), not just `schedule`. Never presents a
 * false success: the original error is still what the caller sees; only the cache is corrected. */
async function resyncPostAfterScheduleConflict(qc: QueryClient, postId: string) {
  try {
    const fresh = await qc.fetchQuery({ queryKey: qk.gmbPost(postId), queryFn: () => gmb.getPost(postId), staleTime: 0, retry: false });
    patchPost(qc, fresh);
  } catch {
    /* the original error is what the user sees; a failed re-read changes nothing */
  }
}

function onScheduleConflict(qc: QueryClient, postId: string) {
  return async (error: unknown) => {
    if (error instanceof ApiError && error.status === 409) await resyncPostAfterScheduleConflict(qc, postId);
  };
}

export function useCreateSchedule(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbPostScheduleInput) => gmb.createSchedule(postId, input),
    retry: false,
    onSuccess: (schedule) => patchSchedule(qc, postId, schedule),
    onError: onScheduleConflict(qc, postId),
  });
}

export function useReschedule(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbPostRescheduleInput) => gmb.reschedulePost(postId, input),
    retry: false,
    onSuccess: (schedule) => patchSchedule(qc, postId, schedule),
    onError: onScheduleConflict(qc, postId),
  });
}

/** A cancelled schedule is never surfaced by `GET /gmb/posts/{id}` (contract: "null ... also when the
 * latest schedule was CANCELLED") — so, unlike create/reschedule, a successful cancel writes `null` into
 * the post's `schedule` field, not the CANCELLED response object itself, to keep the cache identical to
 * what a fresh GET would show. */
export function useCancelSchedule(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.cancelSchedule(postId),
    retry: false,
    onSuccess: () => patchSchedule(qc, postId, null),
    onError: onScheduleConflict(qc, postId),
  });
}
