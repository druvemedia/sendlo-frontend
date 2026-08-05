import { useQuery } from "@tanstack/react-query";
import { instagramService } from "@/services/instagram.service";
import { qk } from "@/lib/query-keys";

// GET /media/{media_id} expects CreatorMedia's own internal id — confirmed
// live, calling it with platform_media_id 422s. Use this only when you
// already have that internal id (e.g. from a gallery you're already viewing).
export function useMediaDetail(mediaId: string | null) {
  return useQuery({
    queryKey: qk.mediaDetail(mediaId ?? ""),
    queryFn: () => instagramService.getMedia(mediaId!),
    enabled: !!mediaId,
    staleTime: 60 * 1000,
  });
}

// Automation.instagram_media_id is CreatorMedia.platform_media_id (Instagram's
// own id, used to match inbound webhook comments) — a different id than
// GET /media/{id} accepts, and there is no "look up by platform_media_id"
// endpoint. The only way to resolve one back to a full CreatorMedia (for a
// thumbnail/caption/permalink) is to search the account's own media list for
// a match — see docs/WORKFLOW_ENGINE_INTEGRATION.md §10.
export function useMediaByPlatformId(accountId: string, platformMediaId: string | null) {
  return useQuery({
    queryKey: ["instagram", "media-by-platform-id", accountId, platformMediaId] as const,
    queryFn: async () => {
      const result = await instagramService.listMedia(accountId, { limit: 100, offset: 0 });
      return result.items.find((m) => m.platform_media_id === platformMediaId) ?? null;
    },
    enabled: !!accountId && !!platformMediaId,
    staleTime: 60 * 1000,
  });
}
