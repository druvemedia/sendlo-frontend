import { apiRequest, apiRequestWithMeta } from "@/services/interceptor";
import { env } from "@/config/env";
import type {
  GmbAccount,
  GmbAutomationSettings,
  GmbAutomationSettingsInput,
  GmbBusinessContext,
  GmbBusinessContextInput,
  GmbConnectRequest,
  GmbConnectResponse,
  GmbLocation,
  GmbPagedResult,
  GmbPost,
  GmbPostGenerateInput,
  GmbPostUpdateInput,
  GmbReplyStatus,
  GmbReview,
} from "@/types/gmb";

/**
 * Thin endpoint layer for `gmb-service` (`/api/v1/gmb/*`, owner JWT). Mirrors the shape of
 * `src/api/review.ts`: one exported object of tiny functions, each a single `apiRequest` call, no
 * caching or React here (that belongs in `src/hooks/gmb/*`).
 *
 * Every route is exactly as specified in docs/GMB_FRONTEND_INTEGRATION.md (sendlo-backend repo),
 * backend frozen at commit 7b811c82955c87448f99c353b9f9b37fc78fee65. No PATCH/DELETE verb exists
 * anywhere in this API.
 *
 * Wired up: accounts/locations, business context / automation settings, reviews + the AI reply
 * workflow, and Local Posts.
 */

const POST_UPDATE_KEYS = ["title", "body", "cta_text", "cta_action_type", "cta_url"] as const;

/** The three keys `PUT /automation` needs — see `updateAutomationSettings`. */
const AUTOMATION_KEYS = ["status", "auto_reply_min_rating", "auto_reply_max_rating"] as const;

const BASE = env.gmbApiUrl;

export const gmb = {
  /* ------------------------------------------------------------------ OAuth / accounts */

  /** Body is optional entirely — no input at all defaults to `platform: "web"` server-side. */
  connectOauth: (input?: GmbConnectRequest) =>
    apiRequest<GmbConnectResponse>(BASE, "/gmb/oauth/connect", { method: "POST", body: input }),

  listAccounts: () => apiRequest<GmbAccount[]>(BASE, "/gmb/accounts"),

  /** Bodyless success: the backend answers `data: null` with only a message, so nothing here (or in a
   * caller) may read an account out of the response. */
  disconnectAccount: (accountId: string) =>
    apiRequest<null>(BASE, `/gmb/accounts/${accountId}/disconnect`, { method: "POST" }),

  /* ------------------------------------------------------------------------- Locations */

  /** Live discovery (calls Google) + list — rate-limited 10/60s server-side; never call this on an
   * automatic interval or on window focus, only on an explicit user-initiated refresh. */
  listLocations: (accountId: string) =>
    apiRequest<GmbLocation[]>(BASE, `/gmb/accounts/${accountId}/locations`),

  enableLocation: (locationId: string) =>
    apiRequest<GmbLocation>(BASE, `/gmb/locations/${locationId}/enable`, { method: "POST" }),

  disableLocation: (locationId: string) =>
    apiRequest<GmbLocation>(BASE, `/gmb/locations/${locationId}/disable`, { method: "POST" }),

  /* ------------------------------------------------------------------ Business context */

  /** Resolves to `null` (still a 200) when no context has ever been saved — a valid empty state. */
  getBusinessContext: (locationId: string) =>
    apiRequest<GmbBusinessContext | null>(BASE, `/gmb/locations/${locationId}/context`),

  /**
   * Partial merge (contract §5): keys left out of `input` (or `undefined`) are not sent and stay
   * unchanged on the server; a key set to `null` is sent and clears that field.
   */
  updateBusinessContext: (locationId: string, input: GmbBusinessContextInput) =>
    apiRequest<GmbBusinessContext>(BASE, `/gmb/locations/${locationId}/context`, { method: "PUT", body: input }),

  /* ---------------------------------------------------------------- Automation settings */

  /** Never null — the server creates the default row on first read. */
  getAutomationSettings: (locationId: string) =>
    apiRequest<GmbAutomationSettings>(BASE, `/gmb/locations/${locationId}/automation`),

  /**
   * Full replacement (contract §5). The server treats a missing field as its default, so a payload
   * that is missing any of the three fields would silently reset it — refuse to send one at all.
   */
  updateAutomationSettings: (locationId: string, input: GmbAutomationSettingsInput) => {
    const complete = AUTOMATION_KEYS.every((k) => input != null && input[k] !== undefined && input[k] !== null);
    if (!complete) {
      return Promise.reject(new Error("Automation settings must include status and both rating bounds."));
    }
    // Build the body explicitly: the endpoint forbids unknown fields (extra: "forbid").
    const body: GmbAutomationSettingsInput = {
      status: input.status,
      auto_reply_min_rating: input.auto_reply_min_rating,
      auto_reply_max_rating: input.auto_reply_max_rating,
    };
    return apiRequest<GmbAutomationSettings>(BASE, `/gmb/locations/${locationId}/automation`, {
      method: "PUT",
      body,
    });
  },

  /* ---------------------------------------------------------------------------- Reviews */

  /** `page` is 1-based, `page_size` 1–100 (contract §2). The list does NOT embed reply state. */
  listReviews: (locationId: string, page: number, pageSize: number) =>
    apiRequestWithMeta<GmbReview[]>(
      BASE,
      `/gmb/locations/${locationId}/reviews?page=${page}&page_size=${pageSize}`,
    ).then(
      ({ data, metadata }): GmbPagedResult<GmbReview> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    ),

  /** An expired review was hard-deleted, so this 404s — indistinguishable from "never existed". */
  getReview: (reviewId: string) => apiRequest<GmbReview>(BASE, `/gmb/reviews/${reviewId}`),

  /** Only QUEUES a sync (contract §4) — the response says nothing about completion. Never retried automatically. */
  syncReviews: (locationId: string) =>
    apiRequest<unknown>(BASE, `/gmb/locations/${locationId}/sync`, { method: "POST" }),

  /* --------------------------------------------------------------------- Reply workflow */

  /** Idempotent: if a draft already exists the server returns it (not an error). */
  generateReply: (reviewId: string) =>
    apiRequest<GmbReplyStatus>(BASE, `/gmb/reviews/${reviewId}/reply`, { method: "POST" }),

  /** Blocked with a 409 once the draft is APPROVED / PUBLISHED / PUBLISH_FAILED / CONFLICT. */
  regenerateReply: (reviewId: string) =>
    apiRequest<GmbReplyStatus>(BASE, `/gmb/reviews/${reviewId}/reply/regenerate`, { method: "POST" }),

  getReplyStatus: (reviewId: string) =>
    apiRequest<GmbReplyStatus>(BASE, `/gmb/reviews/${reviewId}/reply`),

  /** Replaces the single field `reply_text`; the body is built here, so nothing else can ride along. */
  updateReply: (reviewId: string, replyText: string) =>
    apiRequest<GmbReplyStatus>(BASE, `/gmb/reviews/${reviewId}/reply`, {
      method: "PUT",
      body: { reply_text: replyText },
    }),

  /** No body, ever: approval freezes whatever the current draft is server-side. Never calls Google. */
  approveReply: (reviewId: string) =>
    apiRequest<GmbReplyStatus>(BASE, `/gmb/reviews/${reviewId}/reply/approve`, { method: "POST" }),

  /**
   * No body, ever (contract §13): publishing always sends the exact `approved_text` frozen at approval.
   * The signature takes only the id, so a caller cannot supply text — and the request below has no
   * `body` key, so nothing could be sent even if one were forced through.
   */
  publishReply: (reviewId: string) =>
    apiRequest<GmbReplyStatus>(BASE, `/gmb/reviews/${reviewId}/reply/publish`, { method: "POST" }),

  /* ------------------------------------------------------------------------ Local Posts */

  /** Only the documented keys are sent (the endpoint forbids extras); empty/undefined ones are left out. */
  generatePost: (locationId: string, input: GmbPostGenerateInput) => {
    const body: GmbPostGenerateInput = { post_type: input.post_type };
    for (const key of ["topic", "details", "cta_text", "offer_details", "event_details"] as const) {
      if (input[key] !== undefined) body[key] = input[key];
    }
    return apiRequest<GmbPost>(BASE, `/gmb/locations/${locationId}/posts/generate`, { method: "POST", body });
  },

  /** Rows carry their full workflow state inline — no per-row detail fetch is ever needed. */
  listPosts: (locationId: string, page: number, pageSize: number) =>
    apiRequestWithMeta<GmbPost[]>(
      BASE,
      `/gmb/locations/${locationId}/posts?page=${page}&page_size=${pageSize}`,
    ).then(
      ({ data, metadata }): GmbPagedResult<GmbPost> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    ),

  getPost: (postId: string) => apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}`),

  /**
   * FULL REPLACEMENT (contract §11). All five keys must be stated — `null` is a deliberate "cleared",
   * `undefined` is a bug (the server would read a missing CTA field as "clear it"), so an incomplete
   * payload is refused before anything is sent. The body is built key-by-key so nothing extra rides along.
   */
  updatePost: (postId: string, input: GmbPostUpdateInput) => {
    const complete =
      input != null &&
      POST_UPDATE_KEYS.every((k) => input[k] !== undefined) &&
      typeof input.body === "string";
    if (!complete) {
      return Promise.reject(new Error("A post edit must state title, body, cta_text, cta_action_type and cta_url."));
    }
    const body: GmbPostUpdateInput = {
      title: input.title,
      body: input.body,
      cta_text: input.cta_text,
      cta_action_type: input.cta_action_type,
      cta_url: input.cta_url,
    };
    return apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}`, { method: "PUT", body });
  },

  /** No body, ever: approval freezes whatever the current draft is server-side. Never calls Google. */
  approvePost: (postId: string) => apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/approve`, { method: "POST" }),

  /**
   * No body, ever (contract §13): publishing sends exactly the approved snapshot. The signature takes only
   * the id, and the request has no `body` key, so nothing could be sent even if one were forced through.
   */
  publishPost: (postId: string) => apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/publish`, { method: "POST" }),
};
