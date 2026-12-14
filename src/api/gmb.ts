import { apiRequest, apiRequestWithMeta } from "@/services/interceptor";
import { env } from "@/config/env";
import type {
  GmbAccount,
  GmbLocationPhoto,
  GmbPhotoBatch,
  GmbPhotoStatus,
  GmbPhotoSyncResult,
  GmbAuditFix,
  GmbFixCreateResult,
  GmbFixQuota,
  GmbOwnerService,
  GmbOwnerServiceInput,
  GmbOwnerServicesCreateResult,
  GmbOwnerServiceUpdateInput,
  GmbServicesView,
  GmbAudit,
  GmbAuditCreateResult,
  GmbAuditFindingsFilter,
  GmbAuditFindingsResult,
  GmbAuditHistoryItem,
  GmbAuditHistoryQuery,
  GmbAuditAction,
  GmbActionStatusInput,
  GmbActionSummary,
  GmbActionView,
  GmbAuditSchedule,
  GmbAuditScheduleInput,
  GmbAuditScheduleOptions,
  GmbAutomationSettings,
  GmbAutomationSettingsInput,
  GmbBusinessContext,
  GmbBusinessContextInput,
  GmbConnectRequest,
  GmbConnectResponse,
  GrantAutomationConsentInput,
  GmbPostAutomation,
  GmbPostAutomationMode,
  GrantPostAutomationConsentInput,
  GmbLocation,
  GmbPagedResult,
  GmbPost,
  GmbPublicationVerification,
  GmbPostGenerateInput,
  GmbPostRescheduleInput,
  GmbPostSchedule,
  GmbPostScheduleInput,
  GmbPostSeries,
  GmbPostSeriesCreateInput,
  GmbPostSeriesOccurrence,
  GmbPostSeriesOccurrenceStatus,
  GmbPostSeriesUpdateInput,
  GmbPostUpdateInput,
  GmbReplyStatus,
  GmbReview,
  GmbPostListView,
} from "@/types/gmb";

/**
 * Thin endpoint layer for `gmb-service` (`/api/v1/gmb/*`, owner JWT). Mirrors the shape of
 * `src/api/review.ts`: one exported object of tiny functions, each a single `apiRequest` call, no
 * caching or React here (that belongs in `src/hooks/gmb/*`).
 *
 * Every route is exactly as specified in docs/GMB_FRONTEND_INTEGRATION.md (sendlo-backend repo). The
 * pinned backend commit this contract is kept in sync with lives in ONE place —
 * `e2e/gmbBackendModel.ts`'s `BACKEND_COMMIT` (plus its later layered commit constants, e.g.
 * `POST_SCHEDULING_SERIES_COMMIT`) — never duplicated here as a second, driftable literal (GMB-10H
 * audit §C/§19: this file used to cite its own separate, and already-stale, hash).
 *
 * Wired up: accounts/locations, business context / automation settings (incl. the owner logo, GMB-10D.2
 * /10F's `time_zone`), reviews + the AI reply workflow, Local Posts (incl. GMB-10D/10E's thumbnail/media
 * fields), GMB-10F one-time scheduling, GMB-10G recurring post series, and the GMB-AUDIT-1 deep audit.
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

  /* ------------------------------------------------------- GMB-11G: owner service catalog */

  /** The merged read-only view: Google services (read-only) + owner services (editable). */
  getServices: (locationId: string) =>
    apiRequest<GmbServicesView>(BASE, `/gmb/locations/${locationId}/services`),

  /** One item or a pasted list (1–50 items, already split one per line). Duplicates come back in `skipped`. */
  createOwnerServices: (locationId: string, items: GmbOwnerServiceInput[]) =>
    apiRequest<GmbOwnerServicesCreateResult>(BASE, `/gmb/locations/${locationId}/owner-services`, {
      method: "POST",
      body: { items },
    }),

  updateOwnerService: (ownerServiceId: string, input: GmbOwnerServiceUpdateInput) =>
    apiRequest<GmbOwnerService>(BASE, `/gmb/owner-services/${ownerServiceId}`, { method: "PATCH", body: input }),

  deleteOwnerService: (ownerServiceId: string) =>
    apiRequest<null>(BASE, `/gmb/owner-services/${ownerServiceId}`, { method: "DELETE" }),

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

  /**
   * GMB-9D: the ONLY path that may move `reply_mode` to `AUTO_4_5` — deliberately a dedicated
   * endpoint, never reachable through `updateAutomationSettings`'s PUT (contract: that request body
   * has no `reply_mode` key at all). Returns the full settings object (same shape as
   * `getAutomationSettings`) with `automation_consent` populated.
   */
  grantAutomationConsent: (locationId: string, input: GrantAutomationConsentInput) =>
    apiRequest<GmbAutomationSettings>(BASE, `/gmb/locations/${locationId}/automation/consent`, {
      method: "POST",
      body: input,
    }),

  /** No body, ever — revokes whatever consent is currently active. 404s if none is. */
  revokeAutomationConsent: (locationId: string) =>
    apiRequest<GmbAutomationSettings>(BASE, `/gmb/locations/${locationId}/automation/consent/revoke`, {
      method: "POST",
    }),

  /* ------------------------------------- GMB-12H-2: recurring-series post auto-approval */

  /** Mode, effective mode, feature availability and consent. The backend is the only authority on
   * whether automation applies (`effective_post_mode`); nothing here is derived client-side. */
  getPostAutomation: (locationId: string) =>
    apiRequest<GmbPostAutomation>(BASE, `/gmb/locations/${locationId}/automation/posts`),

  /** `AUTO_SERIES` is refused (409) without an active consent or with location automation off.
   * `APPROVAL_REQUIRED` also returns pending auto-approved posts to the owner server-side. */
  setPostAutomationMode: (locationId: string, postMode: GmbPostAutomationMode) =>
    apiRequest<GmbPostAutomation>(BASE, `/gmb/locations/${locationId}/automation/posts`, {
      method: "PUT",
      body: { post_mode: postMode },
    }),

  /** `consentTextVersion` must be the response's own `current_post_consent_text_version` — never a
   * frontend literal (a stale version is a 422). */
  grantPostAutomationConsent: (locationId: string, consentTextVersion: string) =>
    apiRequest<GmbPostAutomation>(BASE, `/gmb/locations/${locationId}/automation/posts/consent`, {
      method: "POST",
      body: { consent_text_version: consentTextVersion } satisfies GrantPostAutomationConsentInput,
    }),

  /** No body. Cancels pending auto-approved schedules server-side; 404 when nothing is active. */
  revokePostAutomationConsent: (locationId: string) =>
    apiRequest<GmbPostAutomation>(BASE, `/gmb/locations/${locationId}/automation/posts/consent/revoke`, {
      method: "POST",
    }),

  /* ---------------------------------------------------------------------------- Reviews */

  /** `page` is 1-based, `page_size` 1–100 (contract §2). GMB-9H: each row also carries `reply` — a
   * batched, list-level reply-workflow summary (see `GmbReviewReplySummary` in `src/types/gmb.ts`) —
   * so the list never needs a per-row reply fetch. */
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
  /** `view` (POST-MGMT-1) filters server-side and drops failed generation attempts; omitted = the original
   * unfiltered list. */
  listPosts: (locationId: string, page: number, pageSize: number, view?: GmbPostListView) =>
    apiRequestWithMeta<GmbPost[]>(
      BASE,
      `/gmb/locations/${locationId}/posts?page=${page}&page_size=${pageSize}${view ? `&status=${view}` : ""}`,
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

  /**
   * GMB-12H-1: approve AND apply new content IN PLACE to a PUBLISHED post's existing Google post (never a new
   * Google post). Same complete five-key payload rule as `updatePost`. Local content only changes once
   * Google confirms.
   */
  updatePostOnGoogle: (postId: string, input: GmbPostUpdateInput) => {
    const complete =
      input != null &&
      POST_UPDATE_KEYS.every((k) => input[k] !== undefined) &&
      typeof input.body === "string";
    if (!complete) {
      return Promise.reject(new Error("A Google update must state title, body, cta_text, cta_action_type and cta_url."));
    }
    const body: GmbPostUpdateInput = {
      title: input.title,
      body: input.body,
      cta_text: input.cta_text,
      cta_action_type: input.cta_action_type,
      cta_url: input.cta_url,
    };
    return apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/google-update`, { method: "POST", body });
  },

  /** GMB-12H-1: delete the post's exact Google post and mark it UNPUBLISHED. No body. Idempotent. */
  unpublishPostFromGoogle: (postId: string) =>
    apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/google`, { method: "DELETE" }),

  /** POST-MGMT-2: set an unpublished post aside (kept, never deleted; cancels its active schedule). No body. */
  discardPost: (postId: string) => apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/discard`, { method: "POST" }),

  /** POST-MGMT-2: return a discarded post to review (GENERATED/EDITED). Never approves, schedules or publishes. */
  restorePost: (postId: string) => apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/restore`, { method: "POST" }),

  /** GMB-12I-1: "Check Google" for a PUBLISH_UNKNOWN post. Read-only on Google; never creates or retries. */
  verifyPostPublication: (postId: string) =>
    apiRequest<GmbPublicationVerification>(BASE, `/gmb/posts/${postId}/verify-publication`, { method: "POST" }),

  /** GMB-12I-1: the owner's explicit decision after a recent NOT_FOUND check; the confirmation is part of the request. */
  markPostNotPublished: (postId: string) =>
    apiRequest<GmbPost>(BASE, `/gmb/posts/${postId}/mark-not-published`, { method: "POST", body: { confirm: true } }),

  /* --------------------------------------------------------- GMB-10F: one-time post scheduling */

  /** Schedule an APPROVED Update post for a future local time. Never implies approval — the post must
   * already be APPROVED (or PUBLISH_FAILED, for a retry-style reschedule) before this succeeds. Returns
   * the SCHEDULE, not the post — a caller must merge it into the cached post's `schedule` field itself
   * (see `src/hooks/gmb/useGmbSchedule.ts`), never assume the shape matches `GmbPost`. */
  createSchedule: (postId: string, input: GmbPostScheduleInput) =>
    apiRequest<GmbPostSchedule>(BASE, `/gmb/posts/${postId}/schedule`, { method: "POST", body: input }),

  /** Moves a SCHEDULED schedule to a new local time (same row, `version` bumped). A stale `version` — the
   * schedule was already re-read or changed server-side since the caller last saw it — is a 409, never
   * silently retried with the old value. */
  reschedulePost: (postId: string, input: GmbPostRescheduleInput) =>
    apiRequest<GmbPostSchedule>(BASE, `/gmb/posts/${postId}/schedule`, { method: "PUT", body: input }),

  /** No body, ever. Idempotent once already CANCELLED; a 409 once the scheduler has started publishing
   * it or it has already reached a terminal outcome. */
  cancelSchedule: (postId: string) => apiRequest<GmbPostSchedule>(BASE, `/gmb/posts/${postId}/schedule`, { method: "DELETE" }),

  /* -------------------------------------------------------------- GMB-10G: recurring post series */

  createPostSeries: (locationId: string, input: GmbPostSeriesCreateInput) =>
    apiRequest<GmbPostSeries>(BASE, `/gmb/locations/${locationId}/post-series`, { method: "POST", body: input }),

  listPostSeries: (locationId: string, page: number, pageSize: number) =>
    apiRequestWithMeta<GmbPostSeries[]>(
      BASE,
      `/gmb/locations/${locationId}/post-series?page=${page}&page_size=${pageSize}`,
    ).then(
      ({ data, metadata }): GmbPagedResult<GmbPostSeries> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    ),

  getPostSeries: (seriesId: string) => apiRequest<GmbPostSeries>(BASE, `/gmb/post-series/${seriesId}`),

  /**
   * Partial edit (`exclude_unset` on the backend): only the keys present in `input` are changed.
   * `version` is always required — the optimistic-concurrency token from the series the caller last
   * read. `start_date` cannot be edited (there is deliberately no field for it on this type at all).
   */
  updatePostSeries: (seriesId: string, input: GmbPostSeriesUpdateInput) =>
    apiRequest<GmbPostSeries>(BASE, `/gmb/post-series/${seriesId}`, { method: "PUT", body: input }),

  /** No body, ever. A COMPLETED series cannot be cancelled (409) — nothing left for it to do. */
  cancelPostSeries: (seriesId: string) => apiRequest<GmbPostSeries>(BASE, `/gmb/post-series/${seriesId}`, { method: "DELETE" }),

  /** No body, ever. Only an ACTIVE series can be paused. */
  pausePostSeries: (seriesId: string) =>
    apiRequest<GmbPostSeries>(BASE, `/gmb/post-series/${seriesId}/pause`, { method: "POST" }),

  /** No body, ever. Only a PAUSED series can be resumed — a CANCELLED/COMPLETED one cannot (409); the
   * caller must create a new series instead. */
  resumePostSeries: (seriesId: string) =>
    apiRequest<GmbPostSeries>(BASE, `/gmb/post-series/${seriesId}/resume`, { method: "POST" }),

  /** `status` is an optional server-side filter (one of `GmbPostSeriesOccurrenceStatus`) — never filter
   * a full unfiltered page client-side instead of passing it. */
  listSeriesOccurrences: (seriesId: string, page: number, pageSize: number, status?: GmbPostSeriesOccurrenceStatus) => {
    const q = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (status) q.set("status", status);
    return apiRequestWithMeta<GmbPostSeriesOccurrence[]>(BASE, `/gmb/post-series/${seriesId}/occurrences?${q}`).then(
      ({ data, metadata }): GmbPagedResult<GmbPostSeriesOccurrence> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    );
  },

  /** Skip one slot without touching the series itself. The slot's key stays occupied (never recreated).
   * No body, ever. A 409 once the occurrence is already publishing, published, or otherwise ended. */
  skipOccurrence: (seriesId: string, occurrenceId: string) =>
    apiRequest<GmbPostSeriesOccurrence>(BASE, `/gmb/post-series/${seriesId}/occurrences/${occurrenceId}/skip`, { method: "POST" }),

  /* ------------------------------------------------------------------- GMB-10D.2: owner logo */

  /**
   * `multipart/form-data`, field name `file` (matches the backend's `UploadFile` parameter name — see
   * `src/api/review.ts`'s `uploadBusinessLogo` for the identical convention). The backend re-encodes the
   * upload into a fresh, metadata-free PNG in a PRIVATE bucket: the RESPONSE NEVER CARRIES A URL, only
   * `has_logo: true` on the returned context — never expect or construct a logo URL from this call.
   */
  uploadLocationLogo: (locationId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<GmbBusinessContext>(BASE, `/gmb/locations/${locationId}/logo`, { method: "POST", body: formData });
  },

  /** GMB-12G-4: the logo as posts will use it (the processed cutout, else the original), as raw `image/png`
   * bytes through the authenticated owner-only route — the logo stays in a private bucket and NO URL exists
   * for it, so render it via `URL.createObjectURL` (see `useGmbLogoPreview`). 404 when there is no logo. */
  getLocationLogo: (locationId: string) =>
    apiRequest<Blob>(BASE, `/gmb/locations/${locationId}/logo`, { responseType: "blob" }),

  /** No body, ever. Idempotent. Returns the context (`has_logo: false`), or `null` if the location has no
   * context row at all yet — that null is a valid response, not an error. */
  deleteLocationLogo: (locationId: string) =>
    apiRequest<GmbBusinessContext | null>(BASE, `/gmb/locations/${locationId}/logo`, { method: "DELETE" }),

  /* ------------------------------------------------------------- GMB-AUDIT-1: Deep Audit */

  /**
   * Queues a deep audit (202). The body is exactly `{location_id}` — the backend rejects any other key
   * (422), and Google profile data is never sent from here. While an audit for the location is still
   * running this returns THAT audit with `created: false` (not an error). 404 unknown/foreign location;
   * 409 `ACCOUNT_DISCONNECTED` / `LOCATION_CONTENT_EXPIRED`; 429 after 5 creates per minute.
   */
  createAudit: (locationId: string) =>
    apiRequest<GmbAuditCreateResult>(BASE, "/gmb/audits", { method: "POST", body: { location_id: locationId } }),

  /** Status for polling, plus the result once finished. 404 for an unknown audit or another user's. */
  getAudit: (auditId: string) => apiRequest<GmbAudit>(BASE, `/gmb/audits/${auditId}`),

  /**
   * GMB-AUDIT-4: the caller's audit history, newest first (`page`/`page_size` ≤ 50). Ownership comes from the
   * token only — a location the caller does not own simply returns no rows. 422 `INVALID_STATUS`.
   */
  listAudits: ({ locationId, status, page, pageSize }: GmbAuditHistoryQuery) => {
    const q = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (locationId) q.set("location_id", locationId);
    if (status) q.set("status", status);
    return apiRequestWithMeta<GmbAuditHistoryItem[]>(BASE, `/gmb/audits?${q.toString()}`).then(
      ({ data, metadata }): GmbPagedResult<GmbAuditHistoryItem> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    );
  },

  /**
   * GMB-AUDIT-4: PDF of a finished audit, built by the backend from the STORED result (no new Google/AI
   * calls). Binary — fetched with the normal auth header as a Blob. 404 unknown/foreign; 409
   * `AUDIT_NOT_FINISHED` / `REPORT_NOT_AVAILABLE`; 500 `REPORT_GENERATION_FAILED`; 429 when rate-limited.
   */
  downloadAuditReport: (auditId: string) =>
    apiRequest<Blob>(BASE, `/gmb/audits/${auditId}/report.pdf`, { responseType: "blob" }),

  /** Server-side `?domain=` / `?outcome=` filters; an omitted filter returns every finding. */
  getAuditFindings: (auditId: string, filter: GmbAuditFindingsFilter = {}) => {
    const q = new URLSearchParams();
    if (filter.domain) q.set("domain", filter.domain);
    if (filter.outcome) q.set("outcome", filter.outcome);
    const qs = q.toString();
    return apiRequest<GmbAuditFindingsResult>(BASE, `/gmb/audits/${auditId}/findings${qs ? `?${qs}` : ""}`);
  },

  // ----------------------------------------------------------------- GMB-AUDIT-5: Action Center
  /** The owner's actions, severity first. `view` = open | completed | dismissed | fixed | all. */
  listActions: ({ locationId, view, page, pageSize }: { locationId?: string; view: GmbActionView; page: number; pageSize: number }) => {
    const q = new URLSearchParams({ view, page: String(page), page_size: String(pageSize) });
    if (locationId) q.set("location_id", locationId);
    return apiRequestWithMeta<GmbAuditAction[]>(BASE, `/gmb/actions?${q.toString()}`).then(
      ({ data, metadata }): GmbPagedResult<GmbAuditAction> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    );
  },

  getActionSummary: (locationId?: string) =>
    apiRequest<GmbActionSummary>(BASE, `/gmb/actions/summary${locationId ? `?location_id=${encodeURIComponent(locationId)}` : ""}`),

  getAction: (actionId: string) => apiRequest<GmbAuditAction>(BASE, `/gmb/actions/${actionId}`),

  /** 409 INVALID_STATUS_TRANSITION / VERSION_CONFLICT / ACTION_VERIFIED_FIXED; same status = no-op. */
  updateActionStatus: (actionId: string, input: GmbActionStatusInput) =>
    apiRequest<GmbAuditAction>(BASE, `/gmb/actions/${actionId}`, { method: "PATCH", body: input }),

  // ------------------------------------------------------------- GMB-AUTOFIX-P2: description fixes
  /** 201 {fix, quota}; 403 PLAN_REQUIRED; 409 FIX_DISABLED / FIX_ALREADY_ACTIVE / GOOGLE_AUTH_FAILED; 422 rules;
   * 429 PROPOSAL_LIMIT_REACHED; 503 ENTITLEMENT_UNAVAILABLE. Never publishes anything. */
  createFix: (actionId: string, input: { source: "AI" | "OWNER"; text?: string }, idempotencyKey?: string) =>
    apiRequest<GmbFixCreateResult>(BASE, `/gmb/actions/${actionId}/fixes`, {
      method: "POST",
      body: input,
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    }),

  getFix: (fixId: string) => apiRequest<GmbAuditFix>(BASE, `/gmb/fixes/${fixId}`),

  /** Newest first. */
  listLocationFixes: (locationId: string) =>
    apiRequest<GmbAuditFix[]>(BASE, `/gmb/locations/${locationId}/fixes?page=1&page_size=50`),

  getFixQuota: (locationId: string) => apiRequest<GmbFixQuota>(BASE, `/gmb/locations/${locationId}/fix-quota`),

  editFix: (fixId: string, input: { text: string; expected_version: number }) =>
    apiRequest<GmbAuditFix>(BASE, `/gmb/fixes/${fixId}`, { method: "PUT", body: input }),

  regenerateFix: (fixId: string) =>
    apiRequest<GmbFixCreateResult>(BASE, `/gmb/fixes/${fixId}/regenerate`, { method: "POST" }),

  /** Consent is bound to the exact text: send the `proposed_value_hash` of the version the owner reviewed. */
  approveFix: (fixId: string, input: { expected_version: number; approved_value_hash: string; consent: true }) =>
    apiRequest<GmbAuditFix>(BASE, `/gmb/fixes/${fixId}/approve`, { method: "POST", body: input }),

  rejectFix: (fixId: string, input: { expected_version: number }) =>
    apiRequest<GmbAuditFix>(BASE, `/gmb/fixes/${fixId}/reject`, { method: "POST", body: input }),

  cancelFix: (fixId: string, input: { expected_version: number }) =>
    apiRequest<GmbAuditFix>(BASE, `/gmb/fixes/${fixId}/cancel`, { method: "POST", body: input }),

  retryFix: (fixId: string, input: { expected_version: number }) =>
    apiRequest<GmbAuditFix>(BASE, `/gmb/fixes/${fixId}/retry`, { method: "POST", body: input }),

  // ------------------------------------------------------------- GMB-PHOTOS-1: business photos
  /**
   * `multipart/form-data`: one `files` part per file plus `category`. Answers 202 with per-file results — the files
   * are only validated, re-encoded and stored privately here; the photo worker uploads them to Google later. Optional
   * `Idempotency-Key`: resending the same files with the same key replays the original batch (`replayed: true`); the
   * same key with other files is 409 `IDEMPOTENCY_KEY_MISMATCH`. 409 `FEATURE_DISABLED` / `LOCATION_NOT_READY` /
   * `ACCOUNT_DISCONNECTED`; 422 bad category or too many files; 429 rate-limited.
   */
  uploadPhotos: (locationId: string, files: File[], category: string, idempotencyKey?: string) => {
    const form = new FormData();
    for (const file of files) form.append("files", file);
    form.append("category", category);
    return apiRequest<GmbPhotoBatch>(BASE, `/gmb/locations/${locationId}/photos`, {
      method: "POST",
      body: form,
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    });
  },

  /** One upload's original per-file results plus every accepted photo's CURRENT state and a progress summary. */
  getPhotoBatch: (locationId: string, batchId: string) =>
    apiRequest<GmbPhotoBatch>(BASE, `/gmb/locations/${locationId}/photo-batches/${batchId}`),

  /** Photos uploaded through Sendlo, newest first (`page_size` ≤ 100). Works even while uploads are switched off. */
  listPhotos: (locationId: string, page: number, pageSize: number, status?: GmbPhotoStatus) => {
    const q = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (status) q.set("status", status);
    return apiRequestWithMeta<GmbLocationPhoto[]>(BASE, `/gmb/locations/${locationId}/photos?${q.toString()}`).then(
      ({ data, metadata }): GmbPagedResult<GmbLocationPhoto> => ({
        items: data ?? [],
        meta: {
          page: metadata?.page ?? page,
          page_size: metadata?.page_size ?? pageSize,
          total: metadata?.total ?? (data ?? []).length,
        },
      }),
    );
  },

  /** Owner-only preview of Sendlo's private copy, as raw `image/jpeg` bytes (there is no URL). 404 once it is gone. */
  getPhotoImage: (locationId: string, photoId: string) =>
    apiRequest<Blob>(BASE, `/gmb/locations/${locationId}/photos/${photoId}/image`, { responseType: "blob" }),

  /** Re-queue a FAILED (retryable) photo. An UNKNOWN photo — Google may already have it — is refused (409
   * `DUPLICATE_RISK_NOT_ACCEPTED`) unless the owner explicitly accepts the duplicate risk. */
  retryPhoto: (locationId: string, photoId: string, acceptDuplicateRisk = false) =>
    apiRequest<GmbLocationPhoto>(BASE, `/gmb/locations/${locationId}/photos/${photoId}/retry`, {
      method: "POST",
      body: { accept_duplicate_risk: acceptDuplicateRisk },
    }),

  /** Deletes Sendlo's record and private copy only — NEVER the Google photo. A PUBLISHED/UNKNOWN photo is refused
   * (409 `PHOTO_ON_GOOGLE`) unless `keepOnGoogle` is true; 409 `PHOTO_UPLOADING` while it is being uploaded. */
  deletePhoto: (locationId: string, photoId: string, keepOnGoogle = false) =>
    apiRequest<{ private_copy_deleted: boolean }>(
      BASE,
      `/gmb/locations/${locationId}/photos/${photoId}${keepOnGoogle ? "?keep_on_google=true" : ""}`,
      { method: "DELETE" },
    ),

  /** Deletes the PUBLISHED photo from Google and marks it REMOVED; the confirmation is part of the request. Repeating
   * it is a no-op. Sendlo's record and private copy are kept. */
  deletePhotoFromGoogle: (locationId: string, photoId: string) =>
    apiRequest<GmbLocationPhoto>(BASE, `/gmb/locations/${locationId}/photos/${photoId}/google`, {
      method: "DELETE",
      body: { confirm: true },
    }),

  /** Read-only check against Google: marks REMOVED only the Sendlo photos Google confirms are gone. Never uploads or
   * deletes anything; an inconclusive Google answer aborts with nothing changed (502 + reason). */
  syncPhotos: (locationId: string) =>
    apiRequest<GmbPhotoSyncResult>(BASE, `/gmb/locations/${locationId}/photos/sync`, { method: "POST" }),

  // ------------------------------------------------------------- GMB-AUDIT-5: recurring audits
  getAuditScheduleOptions:() => apiRequest<GmbAuditScheduleOptions>(BASE, "/gmb/audit-schedules/options"),

  /** The location's live schedule, or null when it has none. */
  getLocationAuditSchedule: (locationId: string) =>
    apiRequest<GmbAuditSchedule | null>(BASE, `/gmb/locations/${locationId}/audit-schedule`),

  /** 409 SCHEDULES_DISABLED / SCHEDULE_EXISTS / SCHEDULE_LIMIT_REACHED / ACCOUNT_DISCONNECTED / LOCATION_CONTENT_EXPIRED. */
  createAuditSchedule: (locationId: string, input: GmbAuditScheduleInput) =>
    apiRequest<GmbAuditSchedule>(BASE, `/gmb/locations/${locationId}/audit-schedule`, { method: "POST", body: input }),

  updateAuditSchedule: (scheduleId: string, input: GmbAuditScheduleInput) =>
    apiRequest<GmbAuditSchedule>(BASE, `/gmb/audit-schedules/${scheduleId}`, { method: "PUT", body: input }),

  /** No body. Withdraws a scheduled run that has not started yet. */
  pauseAuditSchedule: (scheduleId: string) =>
    apiRequest<GmbAuditSchedule>(BASE, `/gmb/audit-schedules/${scheduleId}/pause`, { method: "POST" }),

  resumeAuditSchedule: (scheduleId: string) =>
    apiRequest<GmbAuditSchedule>(BASE, `/gmb/audit-schedules/${scheduleId}/resume`, { method: "POST" }),

  /** No body. Terminal: a cancelled schedule cannot be resumed; create a new one instead. */
  cancelAuditSchedule: (scheduleId: string) =>
    apiRequest<GmbAuditSchedule>(BASE, `/gmb/audit-schedules/${scheduleId}`, { method: "DELETE" }),
};
