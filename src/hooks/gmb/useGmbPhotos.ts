"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { isPhotoInFlight } from "@/lib/gmbPhotos";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbLocationPhoto, GmbPhotoBatch } from "@/types/gmb";

/** While a photo is waiting for or being sent to Google, its list/batch refreshes on this interval. */
export const PHOTO_POLL_MS = 5_000;
export const GMB_PHOTOS_PAGE_SIZE = 20;

/**
 * GMB-PHOTOS-1. Every key is under the location id, so a location switch can never show (or invalidate) another
 * location's photos. Polls only while a photo on the page is QUEUED/UPLOADING — the real worker state, never a
 * client-side estimate.
 */
export function useLocationPhotos(locationId: string, page: number, pageSize = GMB_PHOTOS_PAGE_SIZE) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbPhotos(locationId, page, pageSize),
    queryFn: () => gmb.listPhotos(locationId, page, pageSize),
    enabled: authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 10_000,
    refetchInterval: (query) =>
      (query.state.data?.items ?? []).some((p) => isPhotoInFlight(p.status)) ? PHOTO_POLL_MS : false,
  });
}

/** The batch the owner just uploaded, polled until no accepted photo is still in flight. Seeded with the upload
 * response, so the first render needs no request. */
export function usePhotoBatch(locationId: string, batch: GmbPhotoBatch | null) {
  const authStatus = useAuthStore((s) => s.status);
  const qc = useQueryClient();
  const batchId = batch?.batch_id ?? "";
  const query = useQuery({
    queryKey: qk.gmbPhotoBatch(locationId, batchId),
    queryFn: () => gmb.getPhotoBatch(locationId, batchId),
    enabled: authStatus === "authenticated" && !!batch,
    initialData: batch ?? undefined,
    initialDataUpdatedAt: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (q) => (q.state.data && !q.state.data.progress.done ? PHOTO_POLL_MS : false),
  });
  const done = query.data?.progress.done;
  useEffect(() => {
    // The batch reached its end state: the list must show the same, final statuses.
    if (done && batchId) void qc.invalidateQueries({ queryKey: [...qk.gmbPhotosAll(locationId), "list"] });
  }, [done, batchId, locationId, qc]);
  return query;
}

export function useUploadPhotos(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ files, category, idempotencyKey }: { files: File[]; category: string; idempotencyKey: string }) =>
      gmb.uploadPhotos(locationId, files, category, idempotencyKey),
    onSuccess: (batch) => qc.setQueryData(qk.gmbPhotoBatch(locationId, batch.batch_id), batch),
    onSettled: () => qc.invalidateQueries({ queryKey: [...qk.gmbPhotosAll(locationId), "list"] }),
  });
}

function useInvalidateList(locationId: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [...qk.gmbPhotosAll(locationId), "list"] });
}

export function useRetryPhoto(locationId: string) {
  const invalidate = useInvalidateList(locationId);
  return useMutation({
    retry: false,
    mutationFn: ({ photo, acceptDuplicateRisk }: { photo: GmbLocationPhoto; acceptDuplicateRisk: boolean }) =>
      gmb.retryPhoto(locationId, photo.id, acceptDuplicateRisk),
    onSettled: invalidate,
  });
}

export function useDeletePhoto(locationId: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateList(locationId);
  return useMutation({
    retry: false,
    mutationFn: ({ photo, keepOnGoogle }: { photo: GmbLocationPhoto; keepOnGoogle: boolean }) =>
      gmb.deletePhoto(locationId, photo.id, keepOnGoogle),
    onSuccess: (_data, { photo }) => qc.removeQueries({ queryKey: qk.gmbPhotoImage(locationId, photo.id) }),
    onSettled: invalidate,
  });
}

export function useDeletePhotoFromGoogle(locationId: string) {
  const invalidate = useInvalidateList(locationId);
  return useMutation({
    retry: false,
    mutationFn: (photo: GmbLocationPhoto) => gmb.deletePhotoFromGoogle(locationId, photo.id),
    onSettled: invalidate,
  });
}

export function useSyncPhotos(locationId: string) {
  const invalidate = useInvalidateList(locationId);
  return useMutation({ retry: false, mutationFn: () => gmb.syncPhotos(locationId), onSettled: invalidate });
}

/** Sendlo's private copy as an object URL (the bytes come from an authenticated route; there is no image URL).
 * One fetch per photo — the stored copy never changes — revoked on unmount. */
export function usePhotoPreview(locationId: string, photo: GmbLocationPhoto) {
  const authStatus = useAuthStore((s) => s.status);
  const enabled = photo.has_local_copy;
  const query = useQuery({
    queryKey: qk.gmbPhotoImage(locationId, photo.id),
    queryFn: () => gmb.getPhotoImage(locationId, photo.id),
    enabled: authStatus === "authenticated" && enabled,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || !query.data) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(query.data);
    setObjectUrl(url);
    return () => URL.revokeObjectURL?.(url);
  }, [query.data, enabled]);
  return { ...query, objectUrl };
}
