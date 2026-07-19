import { instagramApiClient } from "@/lib/api/instagram-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import { mockDelay } from "@/lib/mock-delay";
import { mockPosts } from "@/lib/mock-data";
import type { ConnectResponse, InstagramAccount, InstagramStatus } from "@/types/instagram";
import type { InstagramPost } from "@/types/instagram-post";

// One-to-one mirror of instagram-service's real routes — see backend
// integration guide §02 API Reference "instagram-service". No mock branch:
// accounts/status/connect/disconnect are fully-specified backend features.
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
  // the status code, to know which of five branches occurred. See guide §02.
  async oauthCallback(params: { code?: string; state?: string; error?: string; error_description?: string }) {
    const { data } = await instagramApiClient.get<ApiEnvelope<InstagramAccount | null>>("/oauth/callback", {
      params,
    });
    return data; // caller branches on data.data / data.message directly
  },

  // NOT IMPLEMENTED IN BACKEND — no posts/media endpoint exists anywhere in
  // this API surface (guide §00 §3.6, §2.4). Kept mocked so the Posts page
  // still has something to render; do not wire this to a real call.
  async listPosts(): Promise<InstagramPost[]> {
    return mockDelay(mockPosts);
  },
};
