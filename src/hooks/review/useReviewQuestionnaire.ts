"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type {
  GenerateQuestionnaireDraftInput,
  QuestionnaireDraftResponse,
} from "@/types/review";

/**
 * O-07 / O-08 — per-(business, service) AI questionnaire drafts.
 *
 * Verified against review-service `app/api/v1/console/questionnaire_drafts.py`
 * + `app/services/questionnaire_draft_service.py`:
 *  - the ONLY authoring input is a free-text `objective` prompt to the AI
 *    generator; there is NO question/option edit endpoint (read-only preview).
 *  - `GET …/questionnaire-drafts` lists **DRAFT-status versions only**.
 *  - publish: DRAFT → PUBLISHED (archives the prior PUBLISHED version; in-progress
 *    customer sessions keep their pinned version). 409 if not a draft, 422 if the
 *    draft has no questions.
 *  - discard: DRAFT → ARCHIVED. 409 if not a draft.
 *  - generate: 409 "Set the business niche…" if the business has no niche (GAP-5).
 *
 * Mutations inherit `retry: false` from the app QueryClient — never blind-retry
 * a generate (it bills an AI call) or a publish.
 */

export function useQuestionnaireDrafts(
  businessId: string | undefined,
  serviceId: string | undefined,
) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewQuestionnaireDrafts(businessId ?? "", serviceId ?? ""),
    queryFn: () => review.listQuestionnaireDrafts(businessId as string, serviceId as string),
    enabled: status === "authenticated" && !!businessId && !!serviceId,
    staleTime: 15_000,
  });
}

export function useQuestionnaireDraft(
  businessId: string | undefined,
  serviceId: string | undefined,
  versionId: string | undefined,
) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewQuestionnaireDraft(businessId ?? "", serviceId ?? "", versionId ?? ""),
    queryFn: () =>
      review.getQuestionnaireDraft(
        businessId as string,
        serviceId as string,
        versionId as string,
      ),
    enabled: status === "authenticated" && !!businessId && !!serviceId && !!versionId,
    staleTime: 15_000,
  });
}

export function useGenerateDraft(businessId: string, serviceId: string) {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: GenerateQuestionnaireDraftInput = {}) =>
      review.generateQuestionnaireDraft(businessId, serviceId, input),
    onSuccess: (created: QuestionnaireDraftResponse) => {
      qc.setQueryData(
        qk.reviewQuestionnaireDraft(businessId, serviceId, created.id),
        created,
      );
      qc.invalidateQueries({
        queryKey: qk.reviewQuestionnaireDrafts(businessId, serviceId),
      });
    },
  });
}

export function usePublishDraft(businessId: string, serviceId: string) {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (versionId: string) =>
      review.publishQuestionnaireDraft(businessId, serviceId, versionId),
    onSuccess: (_result, versionId) => {
      // Publishing moves the version out of DRAFT — the whole drafts subtree
      // (list + every cached detail) is now stale, so invalidate it wholesale
      // rather than patching local state.
      qc.invalidateQueries({
        queryKey: qk.reviewQuestionnaireDrafts(businessId, serviceId),
      });
      qc.invalidateQueries({
        queryKey: qk.reviewQuestionnaireDraft(businessId, serviceId, versionId),
      });
      // GAP-4: publishing changes what the LIVE preview shows — a separate
      // resource/cache key from the draft, so it needs its own invalidation.
      qc.invalidateQueries({
        queryKey: qk.reviewPublishedQuestionnaire(businessId, serviceId),
      });
    },
  });
}

/**
 * GAP-4 — the LIVE/PUBLISHED questionnaire for a (business, service), i.e.
 * exactly what a new collector session gets right now. A 404 is a normal,
 * expected "nothing published yet" outcome (checkpoint §7 Case A) — render it
 * as an empty state, not a generic error banner; any other status is a real
 * error. Not polled: it only changes when a publish/discard mutation runs
 * elsewhere, which invalidates this key directly (see `usePublishDraft`).
 */
export function usePublishedQuestionnaire(
  businessId: string | undefined,
  serviceId: string | undefined,
) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewPublishedQuestionnaire(businessId ?? "", serviceId ?? ""),
    queryFn: () => review.getPublishedQuestionnaire(businessId as string, serviceId as string),
    enabled: status === "authenticated" && !!businessId && !!serviceId,
    staleTime: 15_000,
  });
}

export function useDiscardDraft(businessId: string, serviceId: string) {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (versionId: string) =>
      review.discardQuestionnaireDraft(businessId, serviceId, versionId),
    onSuccess: (_result, versionId) => {
      qc.removeQueries({
        queryKey: qk.reviewQuestionnaireDraft(businessId, serviceId, versionId),
      });
      qc.invalidateQueries({
        queryKey: qk.reviewQuestionnaireDrafts(businessId, serviceId),
      });
    },
  });
}
