"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { refreshPostAutomationAffected } from "@/hooks/gmb/useGmbPostAutomation";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type {
  GmbPagedResult,
  GmbPostSeries,
  GmbPostSeriesCreateInput,
  GmbPostSeriesOccurrenceStatus,
  GmbPostSeriesUpdateInput,
} from "@/types/gmb";

export const GMB_POST_SERIES_PAGE_SIZE = 20;
export const GMB_SERIES_OCCURRENCES_PAGE_SIZE = 20;

/** GMB-10G: recurring post series. Data layer only — no series form/list/occurrence UI here (see
 * GMB-10H-1's scope boundary). Cache shape mirrors `useGmbPosts.ts` throughout: a series' own detail
 * cache is patched directly from every mutation response (unlike `useGmbSchedule.ts`, these responses
 * ARE the full resource), and occurrences are never optimistically faked — the worker owns their
 * lifecycle, so an occurrence-affecting action only ever invalidates and re-reads. */

export function usePostSeriesList(
  locationId: string | undefined,
  page: number,
  pageSize = GMB_POST_SERIES_PAGE_SIZE,
  options: { enabled?: boolean } = {},
) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: [...qk.gmbPostSeriesAll(locationId ?? ""), page, pageSize],
    queryFn: () => gmb.listPostSeries(locationId as string, page, pageSize),
    enabled: status === "authenticated" && !!locationId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === locationId ? previous : undefined),
  });
}

export function usePostSeries(seriesId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbPostSeries(seriesId ?? ""),
    queryFn: () => gmb.getPostSeries(seriesId as string),
    enabled: status === "authenticated" && !!seriesId,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function useSeriesOccurrences(
  seriesId: string | undefined,
  page: number,
  pageSize = GMB_SERIES_OCCURRENCES_PAGE_SIZE,
  status?: GmbPostSeriesOccurrenceStatus,
  options: { enabled?: boolean } = {},
) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: [...qk.gmbSeriesOccurrences(seriesId ?? "", page), pageSize, status ?? ""],
    queryFn: () => gmb.listSeriesOccurrences(seriesId as string, page, pageSize, status),
    enabled: authStatus === "authenticated" && !!seriesId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === seriesId ? previous : undefined),
  });
}

/** Writes a full `GmbPostSeries` into its own detail cache AND the matching row of every cached list
 * page of its location — same shape as `useGmbPosts.ts`'s `patchPost`. */
function patchSeries(qc: QueryClient, series: GmbPostSeries) {
  qc.setQueryData(qk.gmbPostSeries(series.id), series);
  qc.setQueriesData<GmbPagedResult<GmbPostSeries>>(
    { predicate: (q) => q.queryKey[0] === "gmb" && q.queryKey[1] === "locations" && q.queryKey[3] === "post-series" },
    (page) => (page ? { ...page, items: page.items.map((s) => (s.id === series.id ? series : s)) } : page),
  );
}

async function resyncSeries(qc: QueryClient, seriesId: string) {
  try {
    const fresh = await qc.fetchQuery({ queryKey: qk.gmbPostSeries(seriesId), queryFn: () => gmb.getPostSeries(seriesId), staleTime: 0, retry: false });
    patchSeries(qc, fresh);
  } catch {
    /* the original error is what the user sees; a failed re-read changes nothing */
  }
}

function onSeriesConflict(qc: QueryClient, seriesId: string) {
  return async (error: unknown) => {
    if (error instanceof ApiError && error.status === 409) await resyncSeries(qc, seriesId);
  };
}

export function useCreatePostSeries(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbPostSeriesCreateInput) => gmb.createPostSeries(locationId, input),
    retry: false,
    onSuccess: (series) => {
      qc.setQueryData(qk.gmbPostSeries(series.id), series);
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "gmb" && q.queryKey[1] === "locations" && q.queryKey[2] === locationId && q.queryKey[3] === "post-series" });
    },
  });
}

/** Partial edit with a required `version` (contract: a stale value is a 409 — reconciled by re-reading
 * the series, exactly like `useGmbSchedule.ts`'s reschedule conflict handling). */
export function useUpdatePostSeries(seriesId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbPostSeriesUpdateInput) => gmb.updatePostSeries(seriesId, input),
    retry: false,
    onSuccess: (series, input) => {
      patchSeries(qc, series);
      // GMB-12H-2: switching approval mode can withdraw auto-approved posts and cancel their schedules
      // server-side — re-read them rather than guessing which ones changed.
      if (input.approval_mode !== undefined) refreshPostAutomationAffected(qc, series.gmb_location_id);
    },
    onError: onSeriesConflict(qc, seriesId),
  });
}

export function useCancelPostSeries(seriesId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.cancelPostSeries(seriesId),
    retry: false,
    onSuccess: (series) => patchSeries(qc, series),
    onError: onSeriesConflict(qc, seriesId),
  });
}

export function usePausePostSeries(seriesId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.pausePostSeries(seriesId),
    retry: false,
    onSuccess: (series) => patchSeries(qc, series),
    onError: onSeriesConflict(qc, seriesId),
  });
}

export function useResumePostSeries(seriesId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.resumePostSeries(seriesId),
    retry: false,
    onSuccess: (series) => patchSeries(qc, series),
    onError: onSeriesConflict(qc, seriesId),
  });
}

/**
 * Skip is worker/state-machine territory, not a value the client should fabricate: on success, this
 * invalidates the occurrence query (server is authoritative for the new status) AND the series detail
 * (skipping can move `consecutive_failures`/`consecutive_unapproved` counters), rather than optimistically
 * patching either — matching the brief's "never optimistically fake worker-driven occurrence states."
 */
export function useSkipOccurrence(seriesId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (occurrenceId: string) => gmb.skipOccurrence(seriesId, occurrenceId),
    retry: false,
    onSuccess: () => {
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "gmb" && q.queryKey[1] === "post-series" && q.queryKey[2] === seriesId });
    },
  });
}
