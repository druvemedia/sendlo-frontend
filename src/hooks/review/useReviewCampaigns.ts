"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { CampaignCreateInput, CampaignResponse, CampaignUpdateInput, QrFormat } from "@/types/review";

/** O-04 — campaigns under a location. */
export function useReviewCampaigns(locationId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewCampaigns(locationId ?? ""),
    queryFn: () => review.listCampaigns(locationId as string),
    enabled: status === "authenticated" && !!locationId,
    staleTime: 30_000,
  });
}

export function useReviewCampaign(campaignId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewCampaign(campaignId ?? ""),
    queryFn: () => review.getCampaign(campaignId as string),
    enabled: status === "authenticated" && !!campaignId,
    staleTime: 30_000,
  });
}

export function useCreateCampaign(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CampaignCreateInput) => review.createCampaign(locationId, input),
    onSuccess: (created) => {
      qc.setQueryData(qk.reviewCampaign(created.id), created);
      qc.invalidateQueries({ queryKey: qk.reviewCampaigns(locationId) });
    },
  });
}

export function useUpdateCampaign(locationId: string, campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CampaignUpdateInput) => review.updateCampaign(campaignId, input),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewCampaign(campaignId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewCampaigns(locationId) });
    },
  });
}

/**
 * Activate / deactivate — an OPTIMISTIC toggle with rollback (plan §14.2:
 * "optimistic updates only for cheap toggles … with rollback on error").
 */
export function useSetCampaignActive(locationId: string, campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (active: boolean) =>
      active ? review.activateCampaign(campaignId) : review.deactivateCampaign(campaignId),
    onMutate: async (active) => {
      await qc.cancelQueries({ queryKey: qk.reviewCampaign(campaignId) });
      await qc.cancelQueries({ queryKey: qk.reviewCampaigns(locationId) });
      const prevDetail = qc.getQueryData<CampaignResponse>(qk.reviewCampaign(campaignId));
      const prevList = qc.getQueryData<CampaignResponse[]>(qk.reviewCampaigns(locationId));
      if (prevDetail) qc.setQueryData(qk.reviewCampaign(campaignId), { ...prevDetail, is_active: active });
      if (prevList)
        qc.setQueryData(
          qk.reviewCampaigns(locationId),
          prevList.map((c) => (c.id === campaignId ? { ...c, is_active: active } : c)),
        );
      return { prevDetail, prevList };
    },
    onError: (_err, _active, ctx) => {
      if (ctx?.prevDetail) qc.setQueryData(qk.reviewCampaign(campaignId), ctx.prevDetail);
      if (ctx?.prevList) qc.setQueryData(qk.reviewCampaigns(locationId), ctx.prevList);
    },
    onSuccess: (updated) => qc.setQueryData(qk.reviewCampaign(campaignId), updated),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.reviewCampaigns(locationId) }),
  });
}

export function useDeleteCampaign(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (campaignId: string) => review.deleteCampaign(campaignId),
    onSuccess: (_data, campaignId) => {
      qc.removeQueries({ queryKey: qk.reviewCampaign(campaignId) });
      qc.invalidateQueries({ queryKey: qk.reviewCampaigns(locationId) });
    },
  });
}

/**
 * O-05 — the campaign QR as an object URL. The endpoint returns a RAW PNG/SVG
 * body (not the JSON envelope); `review.getCampaignQr` uses the interceptor's
 * `responseType: "blob"` branch. The object URL is revoked on unmount / refetch.
 */
export function useCampaignQr(campaignId: string | undefined, format: QrFormat, enabled = true) {
  const status = useAuthStore((s) => s.status);
  const query = useQuery({
    queryKey: qk.reviewCampaignQr(campaignId ?? "", format),
    queryFn: () => review.getCampaignQr(campaignId as string, format),
    enabled: status === "authenticated" && !!campaignId && enabled,
    staleTime: Infinity,
    gcTime: 60_000,
  });

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(query.data);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [query.data]);

  return { ...query, objectUrl };
}
