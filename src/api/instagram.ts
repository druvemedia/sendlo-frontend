import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  InstagramAccount,
  InstagramStatus,
  ConnectResponse,
  MediaSyncResult,
  MediaListResult,
  CreatorMedia,
} from "@/types/instagram";

const BASE = env.instagramApiUrl;

export const instagram = {
  connect: () => apiRequest<ConnectResponse>(BASE, "/oauth/connect", { method: "POST" }),

  // GET /oauth/callback is never called from the frontend — Meta redirects straight to the backend,
  // which completes the OAuth exchange server-side and 302s the browser to our own callback page
  // with a bare ?instagram=connected|failed&reason=... flag. See app/instagram/callback/page.tsx.

  listAccounts: () => apiRequest<InstagramAccount[]>(BASE, "/accounts"),

  disconnect: (accountId: string) => apiRequest<null>(BASE, `/accounts/${accountId}/disconnect`, { method: "POST" }),

  getStatus: () => apiRequest<InstagramStatus>(BASE, "/instagram/status"),

  refreshProfile: (accountId: string) =>
    apiRequest<InstagramAccount>(BASE, `/accounts/${accountId}/refresh-profile`, { method: "POST" }),

  syncMedia: (accountId: string) =>
    apiRequest<MediaSyncResult>(BASE, `/accounts/${accountId}/media/sync`, { method: "POST" }),

  listMedia: (accountId: string, { limit = 25, offset = 0 }: { limit?: number; offset?: number } = {}) =>
    apiRequest<MediaListResult>(BASE, `/accounts/${accountId}/media?limit=${limit}&offset=${offset}`),

  getMedia: (mediaId: string) => apiRequest<CreatorMedia>(BASE, `/media/${mediaId}`),
};
