"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";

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
