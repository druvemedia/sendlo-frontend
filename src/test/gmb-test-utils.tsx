import { type ReactElement, type ReactNode } from "react";
import { expect } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import type {
  GmbAccount,
  GmbAudit,
  GmbAuditAnalysis,
  GmbAuditDomainScore,
  GmbAuditFinding,
  GmbAuditScore,
  GmbAutomationConsent,
  GmbAutomationSettings,
  GmbPostAutomation,
  GmbPostAutomationConsent,
  GmbBusinessContext,
  GmbLocation,
  GmbPost,
  GmbPostSchedule,
  GmbPostSeries,
  GmbPostSeriesOccurrence,
  GmbReply,
  GmbReplyStatus,
  GmbReview,
  GmbReviewMediaItem,
  GmbReviewReplySummary,
} from "@/types/gmb";

/** The literal `current_consent_text_version`/`consent_text_version` value every GMB-9I fixture
 * defaults to — kept as ONE local test constant (never imported by production code; see
 * `src/lib/gmbConsent.ts`'s own header for why no such constant lives there any more). A test that
 * must prove the frontend does NOT fall back to a hardcoded value uses a visibly different literal
 * instead of this one (see `automation-status.test.tsx`'s "no hardcoded version" cases). */
export const TEST_CONSENT_TEXT_VERSION = "gmb-reply-automation-consent-2026-09-21-v1";

/** gmb-service base for MSW handlers — matches vitest.config.ts `NEXT_PUBLIC_GMB_API_URL`. */
export const GMB_BASE = "http://gmb.test/api/v1";

/** Success envelope matching `sendlo_shared.responses.success_response` (same shape gmb-service
 * shares with every other Sendlo backend). */
export function envelope<T>(data: T, message = "ok") {
  return {
    success: true,
    message,
    data,
    errors: [],
    metadata: { request_id: "req-test", page: null, page_size: null, total: null },
  };
}

/** Error envelope. Two distinct 422 shapes exist per contract §6: FastAPI/Pydantic-level
 * (`{field,message,type}`) vs service-level `ValidationException` (`{code:"VALIDATION_ERROR",message}`).
 * Callers pass whichever `errors` shape the case under test needs. */
export function errorEnvelope(
  message: string,
  errors: Array<{ code?: string; field?: string; message: string; type?: string; block_reason?: string; reason?: string }> = [],
) {
  return { success: false, message, data: null, errors, metadata: null };
}

/**
 * A structurally-valid JWT with `exp` far in the future so `services/refresh.ts#isExpiringSoon`
 * returns false and `apiRequest` never tries to hit `/auth/refresh` in a test.
 */
const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";

/**
 * The GMB hooks gate their queries on `useAuthStore((s) => s.status) === "authenticated"`, and
 * `apiRequest` attaches a bearer token. Flip the real zustand store — no module mock needed.
 */
export function setAuthenticated() {
  useAuthStore.setState({
    status: "authenticated",
    accessToken: FAR_FUTURE_JWT,
    refreshToken: "test-refresh",
  });
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // gcTime Infinity: tests manipulate the cache directly (setQueryData) with no active
      // observer — a 0 gcTime would collect the entry immediately.
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

/**
 * A client with the defaults `src/providers/QueryProvider.tsx` really ships — `staleTime: 30_000`,
 * `retry: 1`, focus refetch on, mutations never retried — unlike `makeQueryClient()` above, which
 * turns query retries off. Use it when a test must prove that an explicit `retry: false` (not a test
 * default) is what keeps a request from being repeated. `retryDelay` is the only knob: the real
 * default is a 1s back-off, which a test can shorten so a stray retry shows up quickly.
 */
export function makeAppDefaultsQueryClient(opts: { retryDelay?: number } = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true, retryDelay: opts.retryDelay },
      mutations: { retry: false },
    },
  });
}

export function renderWithClient(ui: ReactElement, client = makeQueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...render(ui, { wrapper }) };
}

/** A connected account with sensible defaults; override per test. */
export function makeAccount(over: Partial<GmbAccount> = {}): GmbAccount {
  return {
    id: "acc-1",
    google_user_id: "google-sub-1",
    email: "owner@business.com",
    connected: true,
    token_expires_at: "2026-09-20T15:00:00+00:00",
    created_at: "2026-09-01T10:00:00+00:00",
    ...over,
  };
}

/** A freshly-discovered, not-yet-enabled location (profile fields unsynced), matching contract §20 ex. 3. */
export function makeLocation(over: Partial<GmbLocation> = {}): GmbLocation {
  return {
    id: "loc-1",
    gmb_account_id: "acc-1",
    google_location_resource: "accounts/123/locations/456",
    display_name: "Acme Coffee",
    address: "1 Main St, Springfield",
    is_verified: true,
    enabled: false,
    last_synced_at: "2026-09-19T10:00:00+00:00",
    created_at: "2026-09-01T10:00:00+00:00",
    phone_number: null,
    website_uri: null,
    primary_category_name: null,
    regular_hours: null,
    business_status: null,
    place_id: null,
    last_profile_synced_at: null,
    profile_sync_status: "PENDING",
    profile_sync_error: null,
    review_sync_status: "PENDING",
    last_review_sync_at: null,
    next_review_sync_at: null,
    last_review_sync_error: null,
    ...over,
  };
}

/** What every Google-derived field looks like once Content retention expires (contract §15). */
export function makeExpiredLocation(over: Partial<GmbLocation> = {}): GmbLocation {
  return makeLocation({
    google_location_resource: null,
    display_name: null,
    address: null,
    is_verified: null,
    enabled: true,
    phone_number: null,
    website_uri: null,
    primary_category_name: null,
    regular_hours: null,
    business_status: null,
    place_id: null,
    profile_sync_status: "EXPIRED",
    ...over,
  });
}

/** A saved business context with every field populated; override per test. */
export function makeContext(over: Partial<GmbBusinessContext> = {}): GmbBusinessContext {
  return {
    gmb_location_id: "loc-1",
    business_name: "Acme Coffee",
    category: "Coffee shop",
    description: "Neighbourhood roaster.",
    brand_tone: "warm, concise",
    language: "en",
    brand_instructions: "Always thank the reviewer.",
    forbidden_topics: ["politics", "pricing"],
    preferred_phrases: ["Thanks for stopping by"],
    sign_off: "— The Acme team",
    escalation_contact: "help@acme.example",
    time_zone: "Asia/Kolkata",
    created_by_admin_id: null,
    updated_at: "2026-09-19T10:00:00+00:00",
    has_logo: false,
    ...over,
  };
}

/** Automation settings; defaults to a NON-default state so saving values differ from the server's.
 * `reply_mode` defaults to APPROVAL_REQUIRED (the product default) with no consent — override both
 * together for an AUTO_4_5 scenario, mirroring how the real backend keeps them in lockstep.
 * `current_consent_text_version` (GMB-9H) is always present, even with no consent ever granted. */
export function makeAutomation(over: Partial<GmbAutomationSettings> = {}): GmbAutomationSettings {
  return {
    gmb_location_id: "loc-1",
    status: "AUTOMATION_DISABLED",
    auto_reply_min_rating: 2,
    auto_reply_max_rating: 4,
    reply_mode: "APPROVAL_REQUIRED",
    automation_consent: null,
    current_consent_text_version: TEST_CONSENT_TEXT_VERSION,
    ...over,
  };
}

/** An active (unrevoked) consent grant; override per test. `revoked_by_user_id` (GMB-9H) defaults to
 * `null` (not revoked) — set it alongside `revoked_at` for a revoked-consent fixture. */
/** GMB-12H-2: the backend's live post consent version in tests (deliberately not the reply one). */
export const TEST_POST_CONSENT_VERSION = "gmb-post-automation-consent-2026-10-03-v1";

export function makePostConsent(over: Partial<GmbPostAutomationConsent> = {}): GmbPostAutomationConsent {
  return {
    granted_at: "2026-10-04T10:00:00Z",
    granted_by_user_id: "user-1",
    consent_text_version: TEST_POST_CONSENT_VERSION,
    revoked_at: null,
    revoked_by_user_id: null,
    ...over,
  };
}

/** Defaults to the production-like safe state: feature available, location manual, no consent. */
export function makePostAutomation(over: Partial<GmbPostAutomation> = {}): GmbPostAutomation {
  return {
    gmb_location_id: "loc-1",
    post_mode: "APPROVAL_REQUIRED",
    effective_post_mode: "APPROVAL_REQUIRED",
    feature_enabled: true,
    automation_status: "AUTOMATION_ENABLED",
    post_automation_consent: null,
    current_post_consent_text_version: TEST_POST_CONSENT_VERSION,
    ...over,
  };
}

export function makeConsent(over: Partial<GmbAutomationConsent> = {}): GmbAutomationConsent {
  return {
    granted_at: "2026-09-21T10:00:00+00:00",
    granted_by_user_id: "user-1",
    effective_from: "2026-09-21T10:00:00+00:00",
    revoked_at: null,
    revoked_by_user_id: null,
    consent_text_version: TEST_CONSENT_TEXT_VERSION,
    ...over,
  };
}

/** GMB-9H: a review-list/detail reply summary; defaults to a fresh, OWNER-origin GENERATED draft
 * (mirrors `makeReply()`'s own defaults) with no hold. Override per test — see `makeReply` for the
 * full-detail twin these fields are a strict subset of. */
export function makeReplySummary(over: Partial<GmbReviewReplySummary> = {}): GmbReviewReplySummary {
  return {
    workflow_status: "GENERATED",
    origin: "OWNER",
    approved_by: null,
    published_text: null,
    published_at: null,
    publish_error: null,
    hold_reason: null,
    ...over,
  };
}

export function makeMediaItem(over: Partial<GmbReviewMediaItem> = {}): GmbReviewMediaItem {
  return {
    type: "IMAGE",
    thumbnail_url: "https://lh3.googleusercontent.com/fake-thumb.jpg",
    video_url: null,
    label: null,
    ...over,
  };
}

/** `reply` (GMB-9H) defaults to `null` — "no reply attempt generated yet for this review." Pass
 * `{ reply: makeReplySummary({ ... }) }` for a review with a current attempt. */
export function makeReview(over: Partial<GmbReview> = {}): GmbReview {
  return {
    id: "rev-1",
    gmb_location_id: "loc-1",
    google_review_id: "g-rev-1",
    reviewer_display_name: "Jane D.",
    reviewer_profile_photo_url: null,
    reviewer_anonymous: false,
    star_rating: 5,
    comment: "Great service!",
    google_create_time: "2026-09-10T09:00:00+00:00",
    google_update_time: "2026-09-10T09:00:00+00:00",
    google_reply_comment: null,
    google_reply_state: null,
    google_review_reply_url: null,
    media: [],
    reply_state: "DISCOVERED",
    last_synced_at: "2026-09-19T10:00:00+00:00",
    reply: null,
    ...over,
  };
}

/** A reply draft; defaults to a fresh, OWNER-origin AI draft (GENERATED, never approved).
 * `hold_reason` (GMB-9H) defaults to `null` — it is only ever non-null for an AUTOMATION-origin
 * attempt, and this default is an OWNER one. */
export function makeReply(over: Partial<GmbReply> = {}): GmbReply {
  return {
    attempt: 1,
    reply_text: "Thank you so much, Jane! We loved having you.",
    char_count: 45,
    provider: "template",
    model: null,
    created_at: "2026-09-19T10:00:00+00:00",
    workflow_status: "GENERATED",
    edited_at: null,
    approved_text: null,
    approved_at: null,
    published_at: null,
    publish_error: null,
    origin: "OWNER",
    approved_by: null,
    published_text: null,
    hold_reason: null,
    ...over,
  };
}

/** The `{status, reply}` wrapper every reply endpoint returns (contract §6/§20). */
export function replyStatus(reply: GmbReply | null, status: GmbReplyStatus["status"] = reply ? "ready" : "none"): GmbReplyStatus {
  return { status, reply };
}

/**
 * A freshly generated UPDATE post (GENERATED). Structured-CTA fields start null, like a legacy post.
 * Override per test.
 */
export function makePost(over: Partial<GmbPost> = {}): GmbPost {
  return {
    id: "post-1",
    gmb_location_id: "loc-1",
    post_type: "UPDATE",
    title: "Original title",
    body: "Original body text for the post.",
    cta_text: "Order now",
    provider: "template",
    model: null,
    created_at: "2026-09-19T10:00:00+00:00",
    workflow_status: "GENERATED",
    edited_title: null,
    edited_body: null,
    edited_cta_text: null,
    edited_at: null,
    approved_title: null,
    approved_body: null,
    approved_cta_text: null,
    approved_at: null,
    published_at: null,
    publish_error: null,
    edited_cta_action_type: null,
    edited_cta_url: null,
    approved_cta_action_type: null,
    approved_cta_url: null,
    image_status: null,
    image_url: null,
    google_media_status: null,
    schedule: null,
    series: null,
    ...over,
  };
}

/** GMB-10F: a fresh SCHEDULED schedule for tomorrow morning; override per test. */
export function makeSchedule(over: Partial<GmbPostSchedule> = {}): GmbPostSchedule {
  return {
    id: "sched-1",
    post_id: "post-1",
    status: "SCHEDULED",
    scheduled_for: "2026-09-21T03:30:00+00:00",
    time_zone: "Asia/Kolkata",
    scheduled_for_local: "2026-09-21T09:00",
    version: 1,
    created_at: "2026-09-20T10:00:00+00:00",
    cancelled_at: null,
    published_at: null,
    failure_reason: null,
    failure_message: null,
    utc_offset: "+05:30",
    ...over,
  };
}

/** GMB-10G: a fresh ACTIVE daily 09:00 series with an AUTO template; override per test. */
export function makeSeries(over: Partial<GmbPostSeries> = {}): GmbPostSeries {
  return {
    id: "series-1",
    gmb_location_id: "loc-1",
    status: "ACTIVE",
    paused_reason: null,
    frequency_unit: "DAY",
    interval: 1,
    weekdays: [],
    local_time: "09:00",
    time_zone: "Asia/Kolkata",
    start_date: "2026-09-20",
    end_date: null,
    max_occurrences: null,
    template: { topic_mode: "AUTO", topic: null, details: null, cta_text: null, cta_action_type: null, cta_url: null },
    version: 1,
    pattern_version: 1,
    consecutive_failures: 0,
    consecutive_unapproved: 0,
    created_at: "2026-09-20T10:00:00+00:00",
    updated_at: "2026-09-20T10:00:00+00:00",
    paused_at: null,
    cancelled_at: null,
    completed_at: null,
    ...over,
  };
}

/** GMB-10G: a fresh PENDING_GENERATION occurrence; override per test. */
export function makeOccurrence(over: Partial<GmbPostSeriesOccurrence> = {}): GmbPostSeriesOccurrence {
  return {
    id: "occ-1",
    series_id: "series-1",
    occurrence_date: "2026-09-21",
    scheduled_local: "2026-09-21T09:00",
    scheduled_for: "2026-09-21T03:30:00+00:00",
    time_zone: "Asia/Kolkata",
    dst_adjusted: false,
    status: "PENDING_GENERATION",
    post_id: null,
    schedule_id: null,
    failure_reason: null,
    failure_message: null,
    created_at: "2026-09-20T10:00:00+00:00",
    updated_at: "2026-09-20T10:00:00+00:00",
    utc_offset: "+05:30",
    ...over,
  };
}

/**
 * The workspace may remember ONE thing in the browser: the last-used location id, per Google account
 * (`sendlo_gmb_active_location_<accountId>`). Everything else — review, post and reply ids, generated or
 * typed content — must stay out of storage. `forbidden` lists ids/strings that must appear in no key or value.
 */
export function expectOnlyLocationIdsStored(forbidden: string[] = []) {
  expect(window.sessionStorage.length).toBe(0);
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i) as string;
    const value = window.localStorage.getItem(key) ?? "";
    expect(key.startsWith("sendlo_gmb_active_location_")).toBe(true);
    for (const f of forbidden) {
      expect(key).not.toContain(f);
      expect(value).not.toContain(f);
    }
  }
}

/** Every key written through `Storage.prototype.setItem` (a spy's calls) is the location-only key. */
export function expectOnlyLocationKeysWritten(calls: unknown[][]) {
  for (const [key] of calls) expect(String(key).startsWith("sendlo_gmb_active_location_")).toBe(true);
}

/* ------------------------------------------------------------------- GMB-AUDIT-1 fixtures */

const AUDIT_DOMAINS: Array<[string, string, number]> = [
  ["PROFILE", "Profile Health", 20],
  ["CATEGORIES", "Categories", 10],
  ["SERVICES", "Service Coverage", 10],
  ["REPUTATION", "Reputation", 20],
  ["PHOTOS", "Photos", 10],
  ["POSTS", "Posts & Content", 10],
  ["LOCAL_RELEVANCE", "Local Relevance", 5],
  ["PERFORMANCE", "Performance", 15],
];

/** A domain score shaped exactly like `DomainScore.as_dict()`. */
export function makeDomainScore(domain: string, over: Partial<GmbAuditDomainScore> = {}): GmbAuditDomainScore {
  const [, label, weight] = AUDIT_DOMAINS.find(([d]) => d === domain) ?? [domain, domain, 0];
  return {
    domain,
    label,
    weight,
    status: "SCORED",
    score: 72,
    coverage: 0.9,
    confidence: 0.85,
    counts: { PASS: 5, PARTIAL: 1, FAIL: 1, UNKNOWN: 0, NA: 0, OBSERVED: 0 },
    ...over,
  };
}

/** A PARTIAL-audit result as production returns it today: Performance UNAVAILABLE + INSUFFICIENT_DATA. */
export function makeAuditResult(over: Partial<GmbAuditScore> = {}): GmbAuditScore {
  const domain_scores: GmbAuditScore["domain_scores"] = {};
  for (const [d] of AUDIT_DOMAINS) domain_scores[d] = makeDomainScore(d);
  domain_scores.PERFORMANCE = makeDomainScore("PERFORMANCE", { status: "INSUFFICIENT_DATA", score: null, coverage: 0, confidence: 0 });
  domain_scores.RISK = { domain: "RISK", label: "Risk & Policy", weight: 0, status: "GATE", gate: "NONE", failed_checks: [] };
  return {
    overall_score: 68,
    overall_band: "NEEDS_ATTENTION",
    action_required: false,
    risk_gate: "NONE",
    coverage_pct: 82,
    confidence: 0.66,
    confidence_label: "MEDIUM",
    domain_scores,
    source_status: {
      PROFILE: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      CATEGORIES: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      GOOGLE_UPDATED: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      ATTRIBUTES: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      REVIEWS: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      LOCAL_POSTS: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      MEDIA: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
      PERFORMANCE: { state: "UNAVAILABLE", reason: "performance_api_not_enabled", fetched_at: null },
      SENDLO_CONFIG: { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" },
    },
    finding_counts: { PASS: 60, PARTIAL: 10, FAIL: 8, UNKNOWN: 12, NA: 20, OBSERVED: 10 },
    ...over,
  };
}

export function makeAuditFinding(over: Partial<GmbAuditFinding> = {}): GmbAuditFinding {
  return {
    finding_id: "F-001",
    audit_id: "aud-1",
    // PRF_002 is the catalogue check this default's title/recommendation belong to (UX-2.1 copy is keyed by check id).
    check_id: "PRF_002",
    rule_version: "1",
    outcome: "FAIL",
    severity: "HIGH",
    impact_area: "PROFILE",
    area: "PROFILE",
    title: "Business description is present",
    current_state: "Does not meet: Business description is present",
    recommendation: "Add a business description.",
    confidence: 1,
    source: ["Google Business Profile"],
    sendlo_action: null,
    created_at: "2026-10-10T10:01:00+00:00",
    evidence: { detail: "No description is set", values: { description_length: 0 } },
    ...over,
  };
}

export function makeAuditAnalysis(over: Partial<GmbAuditAnalysis> = {}): GmbAuditAnalysis {
  return {
    executive_summary: [{ text: "Your profile health score is 68 out of 100.", finding_ids: ["F-001"] }],
    overall_interpretation: { text: "This reflects profile health, not search position.", finding_ids: ["F-001"] },
    strengths: [{ text: "Your hours are complete.", finding_ids: ["F-002"] }],
    top_priorities: [
      {
        priority: 1,
        title: "Add a business description",
        why_it_matters: "Customers read it to understand what you offer.",
        recommended_action: "Write a short description of your services.",
        finding_ids: ["F-001"],
      },
    ],
    opportunities: [{ text: "Post more often.", finding_ids: ["F-003"] }],
    domain_insights: [{ domain: "PROFILE", text: "The description is missing.", finding_ids: ["F-001"] }],
    review_themes: [{ theme: "Friendly staff", sentiment: "PRAISE", text: "Customers mention friendly staff.", finding_ids: ["F-050"], review_refs: ["R1"] }],
    local_relevance_insights: [{ text: "Your locality is set.", finding_ids: ["F-060"] }],
    keyword_insights: [],
    thirty_day_plan: [
      { week: 2, action: "Publish a post.", finding_ids: ["F-003"] },
      { week: 1, action: "Add a description.", finding_ids: ["F-001"] },
    ],
    sendlo_actions: [{ feature: "POST_CREATION", text: "Create a Google post with Sendlo", finding_ids: ["F-003"] }],
    ...over,
  };
}

/** An audit shaped exactly like `audit_dict()`; defaults to a finished PARTIAL audit with AI analysis. */
export function makeAudit(over: Partial<GmbAudit> = {}): GmbAudit {
  return {
    id: "aud-1",
    location_id: "loc-1",
    audit_type: "GMB",
    status: "PARTIAL",
    progress_pct: 100,
    is_terminal: true,
    failure_reason: null,
    attempt_count: 1,
    engine_version: "1",
    catalog_version: "1",
    created_at: "2026-10-10T10:00:00+00:00",
    started_at: "2026-10-10T10:00:01+00:00",
    completed_at: "2026-10-10T10:00:40+00:00",
    result: makeAuditResult(),
    business: { name: "Acme Coffee", primary_category: "Coffee shop", locality: "Springfield", early_stage_profile: false },
    analysis: makeAuditAnalysis(),
    analysis_source: "AI",
    evidence_available: true,
    evidence_expires_at: "2026-11-09T10:00:00+00:00",
    result_expires_at: "2026-11-09T10:00:40+00:00",
    disclaimer: "This audit measures the health and completeness of your Google Business Profile. It does not measure where your business appears in Google Search or Maps.",
    ...over,
  };
}

/** A still-running audit at `status`. */
export function makeRunningAudit(status: GmbAudit["status"] = "QUEUED", over: Partial<GmbAudit> = {}): GmbAudit {
  const pct: Record<string, number> = { QUEUED: 0, COLLECTING: 25, ANALYZING: 60, AI_ANALYZING: 80 };
  return makeAudit({
    status,
    progress_pct: pct[status] ?? 0,
    is_terminal: false,
    completed_at: null,
    result: null,
    business: null,
    analysis: null,
    analysis_source: null,
    evidence_available: false,
    evidence_expires_at: null,
    result_expires_at: null,
    ...over,
  });
}

/* ------------------------------------------------------------------- GMB-AUDIT-2 fixtures */

/** A finding with evidence values, keyed like the backend's AUDIT-2 checks. */
export function makeAudit2Finding(checkId: string, over: Partial<GmbAuditFinding> = {}): GmbAuditFinding {
  return makeAuditFinding({ finding_id: `F-${checkId}`, check_id: checkId, ...over });
}

export const AUDIT2_FINDINGS: GmbAuditFinding[] = [
  makeAudit2Finding("PER_001", {
    outcome: "OBSERVED", severity: "MEDIUM", impact_area: "PERFORMANCE", title: "Profile impressions trend",
    evidence: { detail: "1200 profile impressions in the last 28 days vs 1714 in the 28 days before (-30%)",
      values: { last_28_days: 1200, previous_28_days: 1714, change_pct: -30, direction: "down",
        current_period: { from: "2026-09-10", to: "2026-10-07" }, previous_period: { from: "2026-08-13", to: "2026-09-09" } } },
  }),
  makeAudit2Finding("PER_003", {
    outcome: "OBSERVED", severity: "MEDIUM", impact_area: "PERFORMANCE", title: "Calls trend",
    evidence: { detail: "84 call clicks", values: { last_28_days: 84, previous_28_days: 84, change_pct: 0, direction: "flat",
      current_period: { from: "2026-09-10", to: "2026-10-07" } } },
  }),
  // Could not be computed -> must not become a tile.
  makeAudit2Finding("PER_005", { outcome: "UNKNOWN", severity: "MEDIUM", impact_area: "PERFORMANCE", title: "Website clicks trend", evidence: { detail: "No earlier period to compare with", values: {} } }),
  makeAudit2Finding("RSK_011", {
    outcome: "PASS", severity: "HIGH", impact_area: "RISK", title: "No verification or ownership action required",
    evidence: { detail: "Verified and under owner control", values: { google_action: null } },
  }),
  makeAudit2Finding("VER_001", {
    outcome: "OBSERVED", severity: "INFO", impact_area: "RISK", title: "Verification history",
    evidence: { detail: "1 verifications recorded; latest: COMPLETED by SMS", values: {} },
  }),
  makeAudit2Finding("ACT_001", {
    outcome: "FAIL", severity: "MEDIUM", impact_area: "PROFILE", title: "Booking or ordering links for the actions Google supports",
    evidence: { detail: "No link for the available actions: appointment booking",
      values: { applicable_actions: ["appointment booking"], actions_with_links: [], actions_without_links: ["appointment booking"] } },
  }),
];

export function makeAudit2(over: Partial<GmbAudit> = {}): GmbAudit {
  const week = (end: string, v: number | null) => ({
    week_start: end, week_end: end,
    search_impressions: v, maps_impressions: v, calls: v, website_clicks: v, direction_requests: v, bookings: null,
  });
  return makeAudit({
    performance: {
      granularity: "WEEK", data_through: "2026-10-07", history_from: "2025-09-03",
      series: ["search_impressions", "maps_impressions", "calls", "website_clicks", "direction_requests", "bookings"],
      weeks: [week("2026-09-23", null), week("2026-09-30", 300), week("2026-10-07", 250)],
    },
    search_keywords: {
      granularity: "MONTH_RANGE",
      current: {
        months: { from_month: "2026-07", to_month: "2026-09" }, terms_reported: 312, more_terms_not_collected: true,
        top: [
          { keyword: "hair salon vashi", impressions: 120, below_threshold: false, threshold: null },
          { keyword: "keratin treatment", impressions: 40, below_threshold: false, threshold: null },
          { keyword: "waxing near me", impressions: null, below_threshold: true, threshold: 15 },
        ],
      },
      previous: {
        months: { from_month: "2026-04", to_month: "2026-06" }, terms_reported: 280,
        top: [{ keyword: "hair salon vashi", impressions: 80, below_threshold: false, threshold: null }],
      },
    },
    ...over,
  });
}
