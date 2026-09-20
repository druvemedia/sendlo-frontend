import { type ReactElement, type ReactNode } from "react";
import { expect } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import type {
  GmbAccount,
  GmbAutomationSettings,
  GmbBusinessContext,
  GmbLocation,
  GmbPost,
  GmbReply,
  GmbReplyStatus,
  GmbReview,
} from "@/types/gmb";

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
  errors: Array<{ code?: string; field?: string; message: string; type?: string }> = [],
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
    created_by_admin_id: null,
    updated_at: "2026-09-19T10:00:00+00:00",
    ...over,
  };
}

/** Automation settings; defaults to a NON-default state so saving values differ from the server's. */
export function makeAutomation(over: Partial<GmbAutomationSettings> = {}): GmbAutomationSettings {
  return {
    gmb_location_id: "loc-1",
    status: "AUTOMATION_DISABLED",
    auto_reply_min_rating: 2,
    auto_reply_max_rating: 4,
    ...over,
  };
}

export function makeReview(over: Partial<GmbReview> = {}): GmbReview {
  return {
    id: "rev-1",
    gmb_location_id: "loc-1",
    google_review_id: "g-rev-1",
    reviewer_display_name: "Jane D.",
    reviewer_anonymous: false,
    star_rating: 5,
    comment: "Great service!",
    google_create_time: "2026-09-10T09:00:00+00:00",
    google_update_time: "2026-09-10T09:00:00+00:00",
    google_reply_comment: null,
    google_reply_state: null,
    google_review_reply_url: null,
    reply_state: "DISCOVERED",
    last_synced_at: "2026-09-19T10:00:00+00:00",
    ...over,
  };
}

/** A reply draft; defaults to a fresh AI draft (GENERATED). */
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
