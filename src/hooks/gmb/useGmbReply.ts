"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { BLOCKED_MESSAGES, GmbActionBlockedError, replyGuards, type ReplyGuards } from "@/lib/gmbReply";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { GmbReply, GmbReplyStatus, GmbReview } from "@/types/gmb";

/**
 * Lazily loaded: mount this only once a review is opened (never per row of the list). No automatic
 * retry, and no focus refetch — an open editor holds unsaved text.
 */
export function useGmbReplyStatus(reviewId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbReply(reviewId ?? ""),
    queryFn: () => gmb.getReplyStatus(reviewId as string),
    enabled: status === "authenticated" && !!reviewId,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

function cachedReply(qc: QueryClient, reviewId: string): GmbReply | null {
  return qc.getQueryData<GmbReplyStatus>(qk.gmbReply(reviewId))?.reply ?? null;
}

/**
 * GMB-9H/9I: the review LIST now carries its own `reply` summary (`review.reply`), a separate cache
 * entry (`qk.gmbReviewsAll`) from this one (`qk.gmbReply`) — so a reply mutation that only updates
 * `qk.gmbReply` would otherwise leave a STALE `review.reply` sitting in any already-fetched list page.
 * Reads the review's `gmb_location_id` from `qk.gmbReview(reviewId)`'s own cache entry — always
 * populated by the time any reply mutation can run, since `ReplyWorkflowPanel` only ever mounts after
 * `useGmbReview` has already loaded the review it belongs to (see `review-detail.tsx`). Invalidating
 * (not re-fetching outright) is deliberate: it only refetches a list page that is ACTUALLY being
 * observed right now, never forces a background request for a page nobody is looking at.
 */
function invalidateReviewsListFor(qc: QueryClient, reviewId: string) {
  const locationId = qc.getQueryData<GmbReview>(qk.gmbReview(reviewId))?.gmb_location_id;
  if (locationId) void qc.invalidateQueries({ queryKey: qk.gmbReviewsAll(locationId) });
}

/** Re-checks the state machine against the cache at call time (the UI hides buttons, but a handler
 * must not rely on that). No draft in the cache means "unknown" and blocks the action. */
function assertAllowed(qc: QueryClient, reviewId: string, allowed: (g: ReplyGuards) => boolean, message: string) {
  const reply = cachedReply(qc, reviewId);
  if (!reply || !allowed(replyGuards(reply))) throw new GmbActionBlockedError(message);
}

/**
 * Every reply mutation writes the server's returned `{status, reply}` into THIS review's reply cache
 * entry, and (GMB-9H/9I) invalidates the reviews LIST for this review's location, so its own
 * `review.reply` summary doesn't go stale — see `invalidateReviewsListFor`'s own comment. Neither
 * touches the review detail itself (`qk.gmbReview`, except publish, below). None retries. A server
 * 409 means our cached state was stale, so the reply is re-read once to resync.
 */
function useReplyMutation<TVars>(
  reviewId: string,
  run: (vars: TVars) => Promise<GmbReplyStatus>,
  guard?: { allowed: (g: ReplyGuards) => boolean; message: string },
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars) => {
      if (guard) assertAllowed(qc, reviewId, guard.allowed, guard.message);
      return run(vars);
    },
    retry: false,
    onSuccess: (result) => {
      qc.setQueryData(qk.gmbReply(reviewId), result);
      invalidateReviewsListFor(qc, reviewId);
    },
    onError: (error) => {
      if (error instanceof GmbActionBlockedError) return;
      if (error instanceof ApiError && error.status === 409) {
        void qc.invalidateQueries({ queryKey: qk.gmbReply(reviewId) });
      }
    },
  });
}

/** Idempotent server-side: an existing draft comes back as a normal result, not an error. */
export function useGenerateGmbReply(reviewId: string) {
  return useReplyMutation<void>(reviewId, () => gmb.generateReply(reviewId));
}

export function useRegenerateGmbReply(reviewId: string) {
  return useReplyMutation<void>(reviewId, () => gmb.regenerateReply(reviewId), {
    allowed: (g) => g.canRegenerate,
    message: BLOCKED_MESSAGES.regenerate,
  });
}

export function useUpdateGmbReply(reviewId: string) {
  return useReplyMutation<string>(reviewId, (text) => gmb.updateReply(reviewId, text), {
    allowed: (g) => g.canEdit,
    message: BLOCKED_MESSAGES.edit,
  });
}

export function useApproveGmbReply(reviewId: string) {
  return useReplyMutation<void>(reviewId, () => gmb.approveReply(reviewId), {
    allowed: (g) => g.canApprove,
    message: BLOCKED_MESSAGES.approve,
  });
}

/**
 * Publishing takes no variables at all — there is nothing to pass but the review id it was created
 * for. A real Google call happens server-side, and a failure PERSISTS a new state (PUBLISH_FAILED, or
 * CONFLICT) before the HTTP error is raised (contract §16) — so after any failure that actually
 * reached the server, the reply (and the review, for Google's current reply) is re-read once instead
 * of assuming the pre-publish state. Never retried automatically. A 429 changes nothing server-side,
 * so it triggers no re-read.
 */
export function usePublishGmbReply(reviewId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      assertAllowed(qc, reviewId, (g) => g.canPublish, BLOCKED_MESSAGES.publish);
      return gmb.publishReply(reviewId);
    },
    retry: false,
    onSuccess: (result) => {
      qc.setQueryData(qk.gmbReply(reviewId), result);
      // Google's own reply on the review converges immediately after a confirmed publish.
      void qc.invalidateQueries({ queryKey: qk.gmbReview(reviewId) });
      invalidateReviewsListFor(qc, reviewId);
    },
    onError: (error) => {
      if (error instanceof GmbActionBlockedError) return;
      if (error instanceof ApiError && error.status === 429) return;
      void qc.invalidateQueries({ queryKey: qk.gmbReply(reviewId) });
      void qc.invalidateQueries({ queryKey: qk.gmbReview(reviewId) });
      invalidateReviewsListFor(qc, reviewId);
    },
  });
}
