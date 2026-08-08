import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  InstagramAccount,
  InstagramStatus,
  ConnectResponse,
  OAuthCallbackResult,
  MediaSyncResult,
  MediaListResult,
} from "@/types/instagram";

const BASE = env.instagramApiUrl;

export const instagram = {
  connect: () => apiRequest<ConnectResponse>(BASE, "/oauth/connect", { method: "POST" }),

  // GET /oauth/callback is always HTTP 200 regardless of outcome — the caller must inspect the
  // resolved value's shape, never wrap this call in a generic throw-on-non-2xx assumption.
  handleCallback: (query: { code?: string; state?: string; error?: string; error_description?: string }) => {
    const params = new URLSearchParams(
      Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)) as Record<string, string>
    ).toString();
    return apiRequest<OAuthCallbackResult>(BASE, `/oauth/callback?${params}`, { auth: false });
  },

  listAccounts: () => apiRequest<InstagramAccount[]>(BASE, "/accounts"),

  disconnect: (accountId: string) => apiRequest<null>(BASE, `/accounts/${accountId}/disconnect`, { method: "POST" }),

  getStatus: () => apiRequest<InstagramStatus>(BASE, "/instagram/status"),

  refreshProfile: (accountId: string) =>
    apiRequest<InstagramAccount>(BASE, `/accounts/${accountId}/refresh-profile`, { method: "POST" }),

  syncMedia: (accountId: string) =>
    apiRequest<MediaSyncResult>(BASE, `/accounts/${accountId}/media/sync`, { method: "POST" }),

  listMedia: (accountId: string, { limit = 25, offset = 0 }: { limit?: number; offset?: number } = {}) =>
    apiRequest<MediaListResult>(BASE, `/accounts/${accountId}/media?limit=${limit}&offset=${offset}`),
};
