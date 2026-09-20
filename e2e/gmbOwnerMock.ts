import type { Page, Route } from "@playwright/test";

/**
 * Deterministic in-memory fake of `gmb-service` for the GMB owner E2E suite. TEST INFRASTRUCTURE ONLY —
 * registered through `page.route`, never shipped, and never talking to Google. It fakes the owner session
 * (so `/gmb` renders) and implements `/api/v1/gmb/*` as a small state machine that enforces the rules in
 * docs/GMB_FRONTEND_INTEGRATION.md — it deliberately REJECTS the invalid flows a buggy frontend could try
 * (publishing from the wrong state, a body on publish/approve, a post edit with extra keys, a CTA that
 * breaks the URL rules, regenerating after approval, …) so a passing test means the frontend behaved.
 *
 * Failure injection is explicit and per-resource: `queueReplyOutcome` / `queuePostOutcome` decide what the
 * NEXT publish does; `failNext` forces an HTTP error; `finishSync` completes a queued review sync.
 */

const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";
export const NOW = "2026-09-20T09:00:00+00:00";

/** What the next publish of a reply/post does. */
export type PublishOutcome = "success" | "fail" | "unknown" | "conflict" | "ratelimit";

export type CallbackOutcome = { gmb: "connected" } | { gmb: "failed"; reason: string };

function ok(data: unknown, metadata: unknown = { request_id: "req-e2e", page: null, page_size: null, total: null }) {
  return JSON.stringify({ success: true, message: "ok", data, errors: [], metadata });
}
function okPaged(data: unknown, page: number, pageSize: number, total: number) {
  return ok(data, { request_id: "req-e2e", page, page_size: pageSize, total });
}
/** AppException-style error: `errors: [{code, message}]`. */
function err(message: string, code: string) {
  return JSON.stringify({ success: false, message, data: null, errors: [{ code, message }], metadata: null });
}
/** FastAPI-level 422: `errors: [{field, message, type}]`. */
function fastapi422(field: string, message: string, type = "value_error") {
  return JSON.stringify({ success: false, message: "Validation error", data: null, errors: [{ field: `body.${field}`, message, type }], metadata: null });
}
/** Service-level 422: `errors: [{code: "VALIDATION_ERROR", message}]`. */
function service422(message: string) {
  return err(message, "VALIDATION_ERROR");
}

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const CTA_TYPES = ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"];
const URL_TYPES = ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP"];

export interface MockAccount {
  id: string;
  google_user_id: string;
  email: string | null;
  connected: boolean;
  token_expires_at: string | null;
  created_at: string;
}

export interface MockLocation {
  id: string;
  gmb_account_id: string;
  google_location_resource: string | null;
  display_name: string | null;
  address: string | null;
  is_verified: boolean | null;
  enabled: boolean;
  last_synced_at: string | null;
  created_at: string;
  phone_number: string | null;
  website_uri: string | null;
  primary_category_name: string | null;
  regular_hours: Record<string, unknown> | null;
  business_status: string | null;
  place_id: string | null;
  last_profile_synced_at: string | null;
  profile_sync_status: "PENDING" | "OK" | "FAILED" | "EXPIRED";
  profile_sync_error: string | null;
  review_sync_status: "PENDING" | "OK" | "PARTIAL" | "FAILED";
  last_review_sync_at: string | null;
  next_review_sync_at: string | null;
  last_review_sync_error: string | null;
}

export interface MockReview {
  id: string;
  gmb_location_id: string;
  google_review_id: string;
  reviewer_display_name: string | null;
  reviewer_anonymous: boolean | null;
  star_rating: number | null;
  comment: string | null;
  google_create_time: string;
  google_update_time: string;
  google_reply_comment: string | null;
  google_reply_state: string | null;
  google_review_reply_url: string | null;
  reply_state: string;
  last_synced_at: string;
}

export interface MockReply {
  attempt: number;
  reply_text: string | null;
  char_count: number | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  workflow_status: string | null;
  edited_at: string | null;
  approved_text: string | null;
  approved_at: string | null;
  published_at: string | null;
  publish_error: string | null;
}

export interface MockPost {
  id: string;
  gmb_location_id: string;
  post_type: "UPDATE" | "OFFER" | "EVENT";
  title: string | null;
  body: string | null;
  cta_text: string | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  workflow_status: string | null;
  edited_title: string | null;
  edited_body: string | null;
  edited_cta_text: string | null;
  edited_at: string | null;
  approved_title: string | null;
  approved_body: string | null;
  approved_cta_text: string | null;
  approved_at: string | null;
  published_at: string | null;
  publish_error: string | null;
  edited_cta_action_type: string | null;
  edited_cta_url: string | null;
  approved_cta_action_type: string | null;
  approved_cta_url: string | null;
}

export interface LoggedRequest {
  method: string;
  path: string;
  query: string;
  raw: string;
}

interface Failure {
  method: string;
  path: RegExp;
  status: number;
  message: string;
  code: string;
  times: number;
}

export interface GmbMockOptions {
  /** Start with no connected Google account (the connect empty state). */
  noAccounts?: boolean;
  /** Skip the default location set (tests then `addLocation` what they need). */
  noLocations?: boolean;
}

export class GmbOwnerMock {
  accounts: MockAccount[] = [];
  locations: MockLocation[] = [];
  contexts: Record<string, Record<string, unknown>> = {};
  automations: Record<string, { gmb_location_id: string; status: string; auto_reply_min_rating: number; auto_reply_max_rating: number }> = {};
  reviews: MockReview[] = [];
  replies: Record<string, MockReply> = {};
  posts: MockPost[] = [];

  /** Every /gmb request the app made, in order. */
  log: LoggedRequest[] = [];
  /** Requests to the BACKEND's oauth callback — the frontend must never make one. */
  callbackHits = 0;
  connectOutcome: CallbackOutcome = { gmb: "connected" };

  private replyOutcomes: Record<string, PublishOutcome[]> = {};
  private postOutcomes: Record<string, PublishOutcome[]> = {};
  private failures: Failure[] = [];
  private pendingSync = new Set<string>();
  private seq = 0;

  constructor(opts: GmbMockOptions = {}) {
    if (!opts.noAccounts) {
      this.accounts.push({
        id: "acc-1",
        google_user_id: "google-sub-1",
        email: "owner@acme.example",
        connected: true,
        token_expires_at: "2099-01-01T00:00:00+00:00",
        created_at: NOW,
      });
      if (!opts.noLocations) this.seedDefaultLocations();
    }
  }

  /* ------------------------------------------------------------------ seeding */

  private seedDefaultLocations() {
    this.addLocation({ id: "loc-1", display_name: "Acme Coffee", address: "1 Main St, Springfield", is_verified: true, enabled: false, business_status: "OPEN" });
    this.addLocation({
      id: "loc-2",
      display_name: "Acme Bakery",
      address: "9 Oak Ave, Springfield",
      is_verified: null, // tri-state: not yet determined
      enabled: true,
      profile_sync_status: "OK",
      business_status: "TEMPORARILY_RELOCATED", // an open Google enum value the app has never seen
      phone_number: "+1-555-0100",
      website_uri: "https://bakery.acme.example",
      primary_category_name: "Bakery",
    });
    this.addLocation({ id: "loc-3", display_name: "Acme Roasters", address: "3 Mill Rd", is_verified: false, enabled: false });
    this.addLocation({
      id: "loc-4",
      display_name: null,
      address: null,
      is_verified: null,
      enabled: true, // enabled, yet every Google-derived field has been cleared by retention
      google_location_resource: null,
      profile_sync_status: "EXPIRED",
    });
  }

  addLocation(over: Partial<MockLocation> & { id: string }): MockLocation {
    const loc: MockLocation = {
      gmb_account_id: "acc-1",
      google_location_resource: `accounts/123/locations/${over.id}`,
      display_name: null,
      address: null,
      is_verified: true,
      enabled: false,
      last_synced_at: NOW,
      created_at: NOW,
      phone_number: null,
      website_uri: null,
      primary_category_name: null,
      regular_hours: null,
      business_status: null,
      place_id: null,
      last_profile_synced_at: null,
      profile_sync_status: "PENDING",
      profile_sync_error: null,
      review_sync_status: "OK",
      last_review_sync_at: NOW,
      next_review_sync_at: null,
      last_review_sync_error: null,
      ...over,
    };
    this.locations.push(loc);
    return loc;
  }

  private nextId(prefix: string) {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  /** Seeds `n` reviews for a location, newest first by creation time. */
  seedReviews(locationId: string, n: number, over: Partial<MockReview> = {}) {
    for (let i = 1; i <= n; i++) {
      const created = new Date(Date.UTC(2026, 8, 19, 12, 0, 0) - i * 3_600_000).toISOString();
      this.reviews.push({
        id: `rev-${this.reviews.length + 1}`,
        gmb_location_id: locationId,
        google_review_id: `g-${this.reviews.length + 1}`,
        reviewer_display_name: `Reviewer ${this.reviews.length + 1}`,
        reviewer_anonymous: false,
        star_rating: ((i - 1) % 5) + 1,
        comment: `Review number ${this.reviews.length + 1}: lovely place.`,
        google_create_time: created,
        google_update_time: created,
        google_reply_comment: null,
        google_reply_state: null,
        google_review_reply_url: null,
        reply_state: "DISCOVERED",
        last_synced_at: NOW,
        ...over,
      });
    }
  }

  seedPost(over: Partial<MockPost> & { id: string; gmb_location_id: string }): MockPost {
    const post: MockPost = {
      post_type: "UPDATE",
      title: "Autumn menu",
      body: "Our new autumn menu just dropped — pumpkin spice everything!",
      cta_text: "Order now",
      provider: "template",
      model: null,
      created_at: new Date(Date.UTC(2026, 8, 18) + this.posts.length * 1000).toISOString(),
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
    this.posts.push(post);
    return post;
  }

  /* ------------------------------------------------------ test-facing controls */

  /** What the next publish(es) of this reply do. Unqueued publishes succeed. */
  queueReplyOutcome(reviewId: string, ...outcomes: PublishOutcome[]) {
    (this.replyOutcomes[reviewId] ??= []).push(...outcomes);
  }
  queuePostOutcome(postId: string, ...outcomes: PublishOutcome[]) {
    (this.postOutcomes[postId] ??= []).push(...outcomes);
  }
  /** Make the next `times` matching requests fail with an HTTP error (e.g. a 429 or a 502). */
  failNext(method: string, path: RegExp, status: number, opts: { times?: number; message?: string; code?: string } = {}) {
    this.failures.push({ method, path, status, message: opts.message ?? `Injected ${status}`, code: opts.code ?? (status === 429 ? "RATE_LIMITED" : "INTERNAL"), times: opts.times ?? 1 });
  }
  /** Completes a queued review sync: sets the terminal status and adds any newly-synced reviews. */
  finishSync(locationId: string, status: MockLocation["review_sync_status"], newReviews = 0) {
    const loc = this.locations.find((l) => l.id === locationId);
    if (!loc) throw new Error(`unknown location ${locationId}`);
    loc.review_sync_status = status;
    loc.last_review_sync_at = "2026-09-20T10:00:00+00:00";
    if (status === "FAILED") loc.last_review_sync_error = "Google rate limit reached — will retry later";
    this.pendingSync.delete(locationId);
    if (newReviews > 0) this.seedReviews(locationId, newReviews, { reviewer_display_name: "Newly Synced" });
  }
  /** Retention: the review row is hard-deleted, so every read 404s. */
  expireReview(reviewId: string) {
    this.reviews = this.reviews.filter((r) => r.id !== reviewId);
    delete this.replies[reviewId];
  }
  expirePost(postId: string) {
    this.posts = this.posts.filter((p) => p.id !== postId);
  }

  /** Requests whose "METHOD /path" matches. */
  requests(match: RegExp): LoggedRequest[] {
    return this.log.filter((r) => match.test(`${r.method} ${r.path}`));
  }
  count(match: RegExp): number {
    return this.requests(match).length;
  }

  /* ---------------------------------------------------------------- install */

  async install(page: Page) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("sendlo_refresh_token", "e2e-refresh");
        localStorage.setItem("sendlo_remember", "1");
      } catch {
        /* ignore */
      }
    });
    await page.route("**/api/v1/**", (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^\/api\/v1/, "");
    const m = req.method();
    const json = (status: number, payload: string) => route.fulfill({ status, contentType: "application/json", body: payload });

    // ---- app shell (auth / notifications / usage) ----
    if (p === "/auth/refresh" && m === "POST") return json(200, ok({ access_token: FAR_FUTURE_JWT, refresh_token: "e2e-refresh" }));
    if (p === "/auth/me") return json(200, ok({ id: "u-1", name: "Owner One", email: "owner@example.com", email_verified: true, phone_verified: true }));
    if (p.startsWith("/notifications")) return json(200, p === "/notifications/unread-count" ? ok({ count: 0 }) : ok([]));
    if (p === "/usage/summary") return json(200, ok({ plan: null, limits: {}, usage: {} }));

    if (!p.startsWith("/gmb/")) return json(404, err(`unmocked ${m} ${p}`, "NOT_FOUND"));

    const raw = req.postData() ?? "";
    this.log.push({ method: m, path: p, query: url.search, raw });

    // The one route the FRONTEND must never call (Google redirects the browser to it, not fetch).
    if (p === "/gmb/oauth/callback") {
      this.callbackHits++;
      return json(500, err("The oauth callback must never be fetched by the frontend", "UNEXPECTED"));
    }

    // Every other GMB route is authenticated (contract §3).
    if (!/^Bearer\s+\S+/.test(req.headers()["authorization"] ?? "")) return json(401, err("Missing bearer token", "UNAUTHORIZED"));

    const failure = this.failures.find((f) => f.times > 0 && f.method === m && f.path.test(p));
    if (failure) {
      failure.times--;
      return json(failure.status, err(failure.message, failure.code));
    }

    let body: Record<string, unknown> = {};
    let bodyValid = true;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        body = parsed && typeof parsed === "object" ? parsed : {};
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) bodyValid = false;
      } catch {
        bodyValid = false;
      }
    }
    return this.route(m, p, url.searchParams, raw, body, bodyValid, json);
  }

  /* ------------------------------------------------------------------- routes */

  private route(
    m: string,
    p: string,
    q: URLSearchParams,
    raw: string,
    body: Record<string, unknown>,
    bodyValid: boolean,
    json: (status: number, payload: string) => Promise<void>,
  ) {
    let r: RegExpMatchArray | null;

    // ---- OAuth / accounts ----
    if (p === "/gmb/oauth/connect" && m === "POST") {
      const extra = Object.keys(body).filter((k) => k !== "platform");
      if (!bodyValid || extra.length) return json(422, fastapi422(extra[0] ?? "body", "Extra inputs are not permitted", "extra_forbidden"));
      if (body.platform !== undefined && !["web", "ios", "android"].includes(String(body.platform))) return json(422, fastapi422("platform", "Input should be 'web', 'ios' or 'android'", "enum"));
      const o = this.connectOutcome;
      if (o.gmb === "connected") {
        if (!this.accounts.some((a) => a.id === "acc-new")) {
          this.accounts.push({ id: "acc-new", google_user_id: "google-sub-new", email: "second@acme.example", connected: true, token_expires_at: "2099-01-01T00:00:00+00:00", created_at: NOW });
        }
        return json(200, ok({ authorization_url: "/gmb/callback?gmb=connected" }));
      }
      return json(200, ok({ authorization_url: `/gmb/callback?gmb=failed&reason=${encodeURIComponent(o.reason)}` }));
    }
    if (p === "/gmb/accounts" && m === "GET") return json(200, ok(this.accounts));
    if ((r = p.match(/^\/gmb\/accounts\/([^/]+)\/disconnect$/)) && m === "POST") {
      const acc = this.accounts.find((a) => a.id === r![1]);
      if (!acc) return json(404, err("Account not found", "NOT_FOUND"));
      acc.connected = false;
      return json(200, ok(acc));
    }

    // ---- locations ----
    if ((r = p.match(/^\/gmb\/accounts\/([^/]+)\/locations$/)) && m === "GET") {
      if (!this.accounts.some((a) => a.id === r![1])) return json(404, err("Account not found", "NOT_FOUND"));
      return json(200, ok(this.locations.filter((l) => l.gmb_account_id === r![1])));
    }
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/(enable|disable)$/)) && m === "POST") {
      const loc = this.locations.find((l) => l.id === r![1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      loc.enabled = r[2] === "enable";
      if (loc.enabled && loc.profile_sync_status === "PENDING") {
        loc.profile_sync_status = "OK";
        loc.last_profile_synced_at = NOW;
        loc.phone_number ??= "+1-555-0199";
        loc.business_status ??= "OPEN";
      }
      return json(200, ok(loc));
    }

    // ---- business context (partial merge) ----
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/context$/))) {
      const loc = this.locations.find((l) => l.id === r![1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      if (m === "GET") return json(200, ok(this.contexts[loc.id] ?? null));
      if (m === "PUT") {
        if (!bodyValid) return json(422, fastapi422("body", "Input should be a valid dictionary", "dict_type"));
        const allowed = ["business_name", "category", "description", "brand_tone", "language", "brand_instructions", "forbidden_topics", "preferred_phrases", "sign_off", "escalation_contact"];
        const current = this.contexts[loc.id] ?? { gmb_location_id: loc.id, business_name: null, category: null, description: null, brand_tone: null, language: "en", brand_instructions: null, forbidden_topics: null, preferred_phrases: null, sign_off: null, escalation_contact: null, created_by_admin_id: null };
        const next: Record<string, unknown> = { ...current };
        // exclude_unset: only keys PRESENT in the body change; an explicit null clears.
        for (const key of Object.keys(body)) {
          if (!allowed.includes(key)) continue; // unknown keys are ignored on this one schema
          const v = body[key];
          if ((key === "forbidden_topics" || key === "preferred_phrases") && v !== null && !(Array.isArray(v) && v.every((x) => typeof x === "string"))) return json(422, fastapi422(key, "Input should be a valid list of strings", "list_type"));
          if (!["forbidden_topics", "preferred_phrases"].includes(key) && v !== null && typeof v !== "string") return json(422, fastapi422(key, "Input should be a valid string", "string_type"));
          next[key] = key === "language" && v === null ? "en" : v; // language is never null in a response
        }
        next.updated_at = NOW;
        this.contexts[loc.id] = next;
        return json(200, ok(next));
      }
    }

    // ---- automation settings (full replace with server defaults) ----
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/automation$/))) {
      const loc = this.locations.find((l) => l.id === r![1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      const row = (this.automations[loc.id] ??= { gmb_location_id: loc.id, status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 });
      if (m === "GET") return json(200, ok(row));
      if (m === "PUT") {
        const extra = Object.keys(body).filter((k) => !["status", "auto_reply_min_rating", "auto_reply_max_rating"].includes(k));
        if (!bodyValid || extra.length) return json(422, fastapi422(extra[0] ?? "body", "Extra inputs are not permitted", "extra_forbidden"));
        // A missing field falls back to its DEFAULT — a bare {} resets everything (contract §5).
        const status = (body.status ?? "AUTOMATION_ENABLED") as string;
        const min = (body.auto_reply_min_rating ?? 3) as unknown;
        const max = (body.auto_reply_max_rating ?? 5) as unknown;
        if (!["AUTOMATION_ENABLED", "AUTOMATION_DISABLED"].includes(status)) return json(422, fastapi422("status", "Input should be 'AUTOMATION_ENABLED' or 'AUTOMATION_DISABLED'", "enum"));
        for (const [k, v] of [["auto_reply_min_rating", min], ["auto_reply_max_rating", max]] as const) {
          if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 5) return json(422, fastapi422(k, "Input should be a whole number between 1 and 5", "int_range"));
        }
        if ((min as number) > (max as number)) return json(422, service422("auto_reply_min_rating must be less than or equal to auto_reply_max_rating"));
        this.automations[loc.id] = { gmb_location_id: loc.id, status, auto_reply_min_rating: min as number, auto_reply_max_rating: max as number };
        return json(200, ok(this.automations[loc.id]));
      }
    }

    // ---- reviews ----
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/reviews$/)) && m === "GET") {
      const loc = this.locations.find((l) => l.id === r![1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      const page = Number(q.get("page") ?? 1);
      const size = Number(q.get("page_size") ?? 20);
      if (!Number.isInteger(page) || page < 1) return json(422, fastapi422("page", "Input should be greater than or equal to 1", "greater_than_equal"));
      if (!Number.isInteger(size) || size < 1 || size > 100) return json(422, fastapi422("page_size", "Input should be between 1 and 100", "int_range"));
      const all = this.reviews.filter((x) => x.gmb_location_id === loc.id).sort((a, b) => b.google_create_time.localeCompare(a.google_create_time));
      return json(200, okPaged(all.slice((page - 1) * size, page * size), page, size, all.length));
    }
    if ((r = p.match(/^\/gmb\/reviews\/([^/]+)$/)) && m === "GET") {
      const rev = this.reviews.find((x) => x.id === r![1]);
      return rev ? json(200, ok(rev)) : json(404, err("Review not found", "NOT_FOUND"));
    }
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/sync$/)) && m === "POST") {
      const loc = this.locations.find((l) => l.id === r![1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      // Only QUEUES: nothing is fetched or updated until `finishSync` runs.
      loc.review_sync_status = "PENDING";
      this.pendingSync.add(loc.id);
      return json(200, ok({ queued: true }));
    }

    // ---- reply workflow ----
    if ((r = p.match(/^\/gmb\/reviews\/([^/]+)\/reply(?:\/(regenerate|approve|publish))?$/))) return this.replyRoute(m, r[1], r[2], raw, body, bodyValid, json);

    // ---- Local Posts ----
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/posts\/generate$/)) && m === "POST") return this.generatePost(r[1], body, bodyValid, json);
    if ((r = p.match(/^\/gmb\/locations\/([^/]+)\/posts$/)) && m === "GET") {
      const loc = this.locations.find((l) => l.id === r![1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      const page = Number(q.get("page") ?? 1);
      const size = Number(q.get("page_size") ?? 20);
      if (!Number.isInteger(page) || page < 1) return json(422, fastapi422("page", "Input should be greater than or equal to 1", "greater_than_equal"));
      if (!Number.isInteger(size) || size < 1 || size > 100) return json(422, fastapi422("page_size", "Input should be between 1 and 100", "int_range"));
      const all = this.posts.filter((x) => x.gmb_location_id === loc.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return json(200, okPaged(all.slice((page - 1) * size, page * size), page, size, all.length));
    }
    if ((r = p.match(/^\/gmb\/posts\/([^/]+)(?:\/(approve|publish))?$/))) return this.postRoute(m, r[1], r[2], raw, body, bodyValid, json);

    return json(404, err(`unmocked ${m} ${p}`, "NOT_FOUND"));
  }

  /* ------------------------------------------------------------------ replies */

  private replyRoute(
    m: string,
    reviewId: string,
    action: string | undefined,
    raw: string,
    body: Record<string, unknown>,
    bodyValid: boolean,
    json: (status: number, payload: string) => Promise<void>,
  ) {
    const review = this.reviews.find((x) => x.id === reviewId);
    if (!review) return json(404, err("Review not found", "NOT_FOUND"));
    const wrap = (reply: MockReply | null) => ok({ status: reply ? "ready" : "none", reply });
    const reply = this.replies[reviewId];
    const status = reply?.workflow_status;

    if (!action && m === "GET") return json(200, wrap(reply ?? null));

    if (!action && m === "POST") {
      if (reply) return json(200, wrap(reply)); // generate is idempotent
      this.replies[reviewId] = this.newDraft(review, 1);
      return json(200, wrap(this.replies[reviewId]));
    }

    if (action === "regenerate" && m === "POST") {
      if (!reply) return json(404, err("No reply draft exists for this review", "NOT_FOUND"));
      if (status !== "GENERATED" && status !== "EDITED") return json(409, err("This reply has already been approved or published. Edit it explicitly before requesting a new AI draft.", "CONFLICT"));
      if (reply.attempt >= 5) return json(429, err("You have reached the maximum number of generation attempts for this review", "RATE_LIMITED"));
      this.replies[reviewId] = this.newDraft(review, reply.attempt + 1);
      return json(200, wrap(this.replies[reviewId]));
    }

    if (!action && m === "PUT") {
      const extra = Object.keys(body).filter((k) => k !== "reply_text");
      if (!bodyValid || extra.length) return json(422, fastapi422(extra[0] ?? "reply_text", "Extra inputs are not permitted", "extra_forbidden"));
      if (typeof body.reply_text !== "string" || body.reply_text.length < 1) return json(422, fastapi422("reply_text", "String should have at least 1 character", "string_too_short"));
      if (!reply) return json(404, err("No reply draft exists for this review", "NOT_FOUND"));
      const text = body.reply_text;
      if (text.trim().length < 5) return json(422, service422("Reply must be at least 5 characters"));
      if (CONTROL.test(text)) return json(422, service422("Reply contains control characters"));
      // edit() from ANY state is allowed and lands on EDITED — the only way out of the terminal states.
      Object.assign(reply, { reply_text: text, char_count: text.length, workflow_status: "EDITED", edited_at: NOW, publish_error: null });
      return json(200, wrap(reply));
    }

    if (action === "approve" && m === "POST") {
      if (raw) return json(422, fastapi422("body", "This endpoint accepts no request body", "extra_forbidden"));
      if (!reply) return json(404, err("No reply draft exists for this review", "NOT_FOUND"));
      if (status !== "GENERATED" && status !== "EDITED") return json(409, err("This reply can only be approved from GENERATED or EDITED", "CONFLICT"));
      Object.assign(reply, { workflow_status: "APPROVED", approved_text: reply.reply_text, approved_at: NOW });
      return json(200, wrap(reply));
    }

    if (action === "publish" && m === "POST") {
      // Publishing takes NO body — a body here means the frontend tried to send its own text.
      if (raw) return json(422, fastapi422("body", "This endpoint accepts no request body", "extra_forbidden"));
      if (!reply) return json(404, err("No reply draft exists for this review", "NOT_FOUND"));
      if (status === "PUBLISHED") return json(200, wrap(reply)); // idempotent
      if (status === "CONFLICT") return json(409, err("Google already has a different reply for this review", "CONFLICT"));
      if (status !== "APPROVED" && status !== "PUBLISH_FAILED") return json(409, err("This reply must be approved before it can be published", "CONFLICT"));
      const outcome = this.replyOutcomes[reviewId]?.shift() ?? "success";
      if (outcome === "ratelimit") return json(429, err("Too many requests. Limit is 10 per 60s.", "RATE_LIMITED"));
      if (outcome === "conflict") {
        reply.workflow_status = "CONFLICT";
        review.google_reply_comment = "Thanks for visiting! — The Acme team (posted directly on Google)";
        review.google_reply_state = "APPROVED";
        return json(409, err("Google already has a different reply for this review", "CONFLICT"));
      }
      if (outcome === "fail" || outcome === "unknown") {
        Object.assign(reply, { workflow_status: "PUBLISH_FAILED", publish_error: "Google did not confirm the reply as submitted (state='REJECTED')" });
        return json(502, err("Publishing the reply failed: Google did not confirm the reply as submitted", "EXTERNAL_SERVICE_ERROR"));
      }
      Object.assign(reply, { workflow_status: "PUBLISHED", published_at: "2026-09-20T11:00:00+00:00", publish_error: null });
      review.google_reply_comment = reply.approved_text;
      review.google_reply_state = "APPROVED";
      return json(200, wrap(reply));
    }

    return json(405, err("Method not allowed", "METHOD_NOT_ALLOWED"));
  }

  private newDraft(review: MockReview, attempt: number): MockReply {
    const text = `Thank you, ${review.reviewer_display_name ?? "friend"}! We loved having you (draft ${attempt}).`;
    return { attempt, reply_text: text, char_count: text.length, provider: "template", model: null, created_at: NOW, workflow_status: "GENERATED", edited_at: null, approved_text: null, approved_at: null, published_at: null, publish_error: null };
  }

  /* -------------------------------------------------------------------- posts */

  private generatePost(locationId: string, body: Record<string, unknown>, bodyValid: boolean, json: (status: number, payload: string) => Promise<void>) {
    const loc = this.locations.find((l) => l.id === locationId);
    if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
    const allowed = ["post_type", "topic", "details", "cta_text", "offer_details", "event_details"];
    const extra = Object.keys(body).filter((k) => !allowed.includes(k));
    if (!bodyValid || extra.length) return json(422, fastapi422(extra[0] ?? "body", "Extra inputs are not permitted", "extra_forbidden"));
    const type = body.post_type;
    if (type !== "UPDATE" && type !== "OFFER" && type !== "EVENT") return json(422, fastapi422("post_type", "Input should be 'UPDATE', 'OFFER' or 'EVENT'", "enum"));
    const blank = (v: unknown) => typeof v !== "string" || v.trim() === "";
    if (type === "OFFER" && blank(body.offer_details)) return json(422, service422("offer_details is required for OFFER posts"));
    if (type === "EVENT" && blank(body.event_details)) return json(422, service422("event_details is required for EVENT posts"));
    const topic = typeof body.topic === "string" && body.topic.trim() ? body.topic.trim() : type.toLowerCase();
    const detail = type === "OFFER" ? (body.offer_details as string) : type === "EVENT" ? (body.event_details as string) : (typeof body.details === "string" ? body.details : "");
    const post = this.seedPost({
      id: this.nextId("post"),
      gmb_location_id: locationId,
      post_type: type,
      title: `${topic} — draft`,
      body: `Fresh from Acme: ${topic}. ${detail}`.trim().padEnd(20, "."),
      cta_text: typeof body.cta_text === "string" && body.cta_text ? body.cta_text : null,
      created_at: new Date(Date.UTC(2026, 8, 20, 9, 0, 0) + this.posts.length * 1000).toISOString(),
    });
    return json(200, ok(post));
  }

  private postRoute(
    m: string,
    postId: string,
    action: string | undefined,
    raw: string,
    body: Record<string, unknown>,
    bodyValid: boolean,
    json: (status: number, payload: string) => Promise<void>,
  ) {
    const post = this.posts.find((x) => x.id === postId);
    if (!post) return json(404, err("Post not found", "NOT_FOUND"));
    const status = post.workflow_status;

    if (!action && m === "GET") return json(200, ok(post));

    if (!action && m === "PUT") {
      // FULL REPLACEMENT: every editable field is replaced; a missing/null CTA field CLEARS it (contract §11).
      const allowed = ["title", "body", "cta_text", "cta_action_type", "cta_url"];
      const extra = Object.keys(body).filter((k) => !allowed.includes(k));
      if (!bodyValid || extra.length) return json(422, fastapi422(extra[0] ?? "body", "Extra inputs are not permitted", "extra_forbidden"));
      if (typeof body.body !== "string") return json(422, fastapi422("body", "Field required", "missing"));
      const type = (body.cta_action_type ?? null) as string | null;
      if (type !== null && !CTA_TYPES.includes(type)) return json(422, fastapi422("cta_action_type", "Input should be 'BOOK', 'ORDER', 'SHOP', 'LEARN_MORE', 'SIGN_UP' or 'CALL'", "enum"));
      for (const k of ["title", "cta_text", "cta_url"] as const) if (body[k] != null && typeof body[k] !== "string") return json(422, fastapi422(k, "Input should be a valid string", "string_type"));
      const title = (body.title ?? null) as string | null;
      const ctaText = (body.cta_text ?? null) as string | null;
      const url = (body.cta_url ?? null) as string | null;
      if (body.body.trim().length < 10) return json(422, service422("Post text must be at least 10 characters"));
      if (CONTROL.test(body.body)) return json(422, service422("Post text contains control characters"));
      if (title !== null && (title.length > 255 || CONTROL.test(title))) return json(422, service422("Invalid title"));
      if (ctaText !== null && (ctaText.length > 255 || CONTROL.test(ctaText))) return json(422, service422("Invalid CTA text"));
      if (type === null && url !== null) return json(422, service422("url_without_action_type"));
      if (type !== null && URL_TYPES.includes(type) && url === null) return json(422, service422("url_required_for_action_type"));
      if (type === "CALL" && url !== null) return json(422, service422("url_must_be_absent_for_call"));
      if (url !== null && (!/^https?:\/\//.test(url) || url.length > 2048 || CONTROL.test(url))) return json(422, service422("Invalid CTA url"));
      Object.assign(post, { edited_title: title, edited_body: body.body, edited_cta_text: ctaText, edited_cta_action_type: type, edited_cta_url: url, workflow_status: "EDITED", edited_at: NOW, publish_error: null });
      return json(200, ok(post));
    }

    if (action === "approve" && m === "POST") {
      if (raw) return json(422, fastapi422("body", "This endpoint accepts no request body", "extra_forbidden"));
      if (status !== "GENERATED" && status !== "EDITED") return json(409, err("This post can only be approved from GENERATED or EDITED", "CONFLICT"));
      Object.assign(post, {
        workflow_status: "APPROVED",
        approved_title: post.edited_title ?? post.title,
        approved_body: post.edited_body ?? post.body,
        approved_cta_text: post.edited_cta_text ?? post.cta_text,
        approved_cta_action_type: post.edited_cta_action_type,
        approved_cta_url: post.edited_cta_url,
        approved_at: NOW,
      });
      return json(200, ok(post));
    }

    if (action === "publish" && m === "POST") {
      if (raw) return json(422, fastapi422("body", "This endpoint accepts no request body", "extra_forbidden"));
      if (status === "PUBLISHED") return json(200, ok(post)); // idempotent
      if (status === "PUBLISH_UNKNOWN") {
        return json(409, err("This post's previous publish outcome could not be confirmed and requires manual verification (check Google Business Profile directly) before it can be edited and republished — it cannot be retried automatically.", "CONFLICT"));
      }
      if (status !== "APPROVED" && status !== "PUBLISH_FAILED") return json(409, err("This post must be approved before it can be published", "CONFLICT"));
      if (post.post_type !== "UPDATE") {
        post.workflow_status = "PUBLISH_FAILED";
        post.publish_error = `Publishing ${post.post_type} posts is not currently supported`;
        return json(502, err(`Publishing the post failed: ${post.publish_error}`, "EXTERNAL_SERVICE_ERROR"));
      }
      const outcome = this.postOutcomes[postId]?.shift() ?? "success";
      if (outcome === "ratelimit") return json(429, err("Too many requests. Limit is 10 per 60s.", "RATE_LIMITED"));
      if (outcome === "unknown") {
        post.workflow_status = "PUBLISH_UNKNOWN";
        post.publish_error = "Publish outcome could not be confirmed after a network failure";
        return json(502, err("Publishing the post failed: Publish outcome could not be confirmed after a network failure; a post may have been created — verify directly on Google Business Profile before editing and republishing", "EXTERNAL_SERVICE_ERROR"));
      }
      if (outcome === "fail" || outcome === "conflict") {
        post.workflow_status = "PUBLISH_FAILED";
        post.publish_error = "Google did not confirm the post as submitted (state='REJECTED')";
        return json(502, err("Publishing the post failed: Google did not confirm the post as submitted", "EXTERNAL_SERVICE_ERROR"));
      }
      Object.assign(post, { workflow_status: "PUBLISHED", published_at: "2026-09-20T11:00:00+00:00", publish_error: null });
      return json(200, ok(post));
    }

    return json(405, err("Method not allowed", "METHOD_NOT_ALLOWED"));
  }
}
