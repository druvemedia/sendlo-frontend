"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

/**
 * GMB-10D.2: the owner logo. Data layer only — no upload/preview UI here (see GMB-10H-1's scope
 * boundary). Both endpoints return the FULL `BusinessContextResponse`, so — same reasoning as
 * `context-form.tsx`'s own save — the response is written directly into the context cache; there is
 * never a reason to refetch afterward. Neither response ever carries a logo URL or object key (the
 * backend excludes both from every serialisation), so nothing here should ever expect one: only
 * `has_logo` changes.
 */
export function useUploadLogo(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => gmb.uploadLocationLogo(locationId, file),
    retry: false,
    onSuccess: (context) => qc.setQueryData(qk.gmbContext(locationId), context),
  });
}

export function useDeleteLogo(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.deleteLocationLogo(locationId),
    retry: false,
    onSuccess: (context) => qc.setQueryData(qk.gmbContext(locationId), context),
  });
}

/**
 * GMB-12G-4: the owner's logo preview as an object URL. The image comes from the authenticated owner-only
 * route as a blob (an `<img src>` can't carry the bearer token, and the logo has no URL by design) — same
 * pattern as the review QR (`useCampaignQr`). Keyed by the context's `updated_at`, so a replace/remove
 * (which writes a fresh context into the cache) can never leave the old image on screen. One fetch per
 * logo version: no polling, no retry, no refetch on focus. The object URL is revoked on change/unmount.
 */
export function useGmbLogoPreview(locationId: string, version: string | undefined, enabled: boolean) {
  const status = useAuthStore((s) => s.status);
  const query = useQuery({
    queryKey: qk.gmbLogoPreview(locationId, version ?? ""),
    queryFn: () => gmb.getLocationLogo(locationId),
    enabled: status === "authenticated" && enabled && !!version,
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
