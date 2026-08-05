import { instagramApiClient } from "@/lib/api/instagram-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type { ConnectResponse, InstagramAccount, InstagramStatus } from "@/types/instagram";
import type { CreatorMedia, MediaListResult, MediaSyncResult } from "@/types/media";

// One-to-one mirror of instagram-service's real routes — see
// INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md. No mock branch: accounts/
// status/connect/disconnect/refresh-profile/media are all fully-specified
// backend features.
export const instagramService = {
  async listAccounts(): Promise<InstagramAccount[]> {
    const { data } = await instagramApiClient.get<ApiEnvelope<InstagramAccount[]>>("/accounts");
    return unwrap(data);
  },

  async status(): Promise<InstagramStatus> {
    const { data } = await instagramApiClient.get<ApiEnvelope<InstagramStatus>>("/instagram/status");
    return unwrap(data);
  },

  async connect(): Promise<ConnectResponse> {
    const { data } = await instagramApiClient.post<ApiEnvelope<ConnectResponse>>("/oauth/connect");
    return unwrap(data);
  },

  async disconnect(accountId: string): Promise<void> {
    await instagramApiClient.post(`/accounts/${accountId}/disconnect`);
  },

  // `GET /oauth/callback` is unauthenticated (Meta can't carry a bearer token)
  // and always returns HTTP 200 — the caller must inspect data/message, never
  // the status code, to know which branch occurred (success, denied,
  // missing-params, invalid-state, no-account-found, or — since the Instagram
  // Login migration — "this is a personal account, connect a Business or
  // Creator account instead").
  async oauthCallback(params: { code?: string; state?: string; error?: string; error_description?: string }) {
    const { data } = await instagramApiClient.get<ApiEnvelope<InstagramAccount | null>>("/oauth/callback", {
      params,
    });
    return data; // caller branches on data.data / data.message directly
  },

  // Re-fetches profile fields only (picture, followers, bio, etc.) — never
  // touches the access token itself, that's the backend's own automatic
  // token_refresh_worker. Also runs on a 24h schedule automatically; this is
  // for an explicit "Refresh" button, not something to poll.
  async refreshProfile(accountId: string): Promise<InstagramAccount> {
    const { data } = await instagramApiClient.post<ApiEnvelope<InstagramAccount>>(
      `/accounts/${accountId}/refresh-profile`
    );
    return unwrap(data);
  },

  // Incremental — cheap to call repeatedly, synced_count: 0 is a normal
  // "already up to date" result, not an error.
  async syncMedia(accountId: string): Promise<MediaSyncResult> {
    const { data } = await instagramApiClient.post<ApiEnvelope<MediaSyncResult>>(
      `/accounts/${accountId}/media/sync`
    );
    return unwrap(data);
  },

  // Reads Sendlo's own storage, never calls Meta live — the one paginated
  // list endpoint in the entire product, real offset-based pagination.
  async listMedia(accountId: string, params: { limit?: number; offset?: number } = {}): Promise<MediaListResult> {
    const { data } = await instagramApiClient.get<ApiEnvelope<MediaListResult>>(
      `/accounts/${accountId}/media`,
      { params: { limit: params.limit ?? 25, offset: params.offset ?? 0 } }
    );
    return unwrap(data);
  },

  async getMedia(mediaId: string): Promise<CreatorMedia> {
    const { data } = await instagramApiClient.get<ApiEnvelope<CreatorMedia>>(`/media/${mediaId}`);
    return unwrap(data);
  },
};
