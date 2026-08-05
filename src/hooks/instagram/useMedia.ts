import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { instagramService } from "@/services/instagram.service";
import { qk } from "@/lib/query-keys";

// GET /accounts/{id}/media — the one paginated list endpoint in the whole
// product (real offset pagination), unlike every other unpaginated list.
export function useMediaList(accountId: string, { limit = 25, offset = 0 } = {}) {
  return useQuery({
    queryKey: qk.mediaList(accountId, offset),
    queryFn: () => instagramService.listMedia(accountId, { limit, offset }),
    staleTime: 30 * 1000,
    retry: 1,
    enabled: !!accountId,
  });
}

// POST /accounts/{id}/media/sync — incremental; synced_count: 0 is a normal
// "already up to date" result, not an error.
export function useSyncMedia(accountId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => instagramService.syncMedia(accountId),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: qk.mediaAll(accountId) });
      toast.success(result.synced_count > 0 ? `Synced ${result.synced_count} new post(s)` : "Already up to date");
    },
    onError: () => toast.error("Couldn't sync media. Try again."),
  });
}
