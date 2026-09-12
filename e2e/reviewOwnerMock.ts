import type { Page, Route } from "@playwright/test";

/**
 * Playwright test double for the FRONTEND-3 owner flow. TEST INFRASTRUCTURE
 * ONLY — registered via `page.route`, never shipped. It fakes the creator-JWT
 * session (so `/reviews` renders) and implements the verified `/api/v1/review/*`
 * console contract as a small state machine. A real seeded backend run is done
 * by pointing the app at review-service and skipping this.
 */

const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";

function ok(data: unknown, message = "ok") {
  return JSON.stringify({
    success: true,
    message,
    data,
    errors: [],
    metadata: { request_id: "req-e2e", page: null, page_size: null, total: null },
  });
}
function okPaged(data: unknown, page: number, pageSize: number, total: number) {
  return JSON.stringify({
    success: true,
    message: "ok",
    data,
    errors: [],
    metadata: { request_id: "req-e2e", page, page_size: pageSize, total },
  });
}
function err(message: string, code?: string) {
  return JSON.stringify({ success: false, message, errors: code ? [{ code, message }] : [], data: null, metadata: null });
}

interface Business {
  id: string;
  name: string;
  description: string | null;
  niche: string | null;
  niche_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
interface Location {
  id: string;
  business_id: string;
  name: string;
  address: string | null;
  area_served: string | null;
  google_review_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
interface Campaign {
  id: string;
  location_id: string;
  name: string;
  campaign_type: string;
  public_token: string;
  public_review_url: string;
  google_review_url: string | null;
  effective_google_review_url: string | null;
  is_active: boolean;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export const NOW = "2026-01-01T00:00:00Z";

interface DraftVersion {
  id: string;
  question_set_id: string;
  business_id: string;
  service_id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  generated_by: "MANUAL" | "AI";
  generation_provider: string | null;
  generation_model: string | null;
  generation_input_hash: string | null;
  source_version_id: string | null;
  generation_input_snapshot: Record<string, unknown> | null;
  generation_prompt_tokens: number | null;
  generation_completion_tokens: number | null;
  generated_at: string | null;
  created_at: string;
  questions: Array<{
    id: string;
    kind: string;
    prompt: string;
    position: number;
    is_required: boolean;
    max_length: number | null;
    options: Array<{ id: string; value: string; label: string; position: number }>;
  }>;
}

const TIMESERIES_METRICS = [
  "sessions_started",
  "sessions_rated",
  "reviews_collected",
  "private_feedback",
  "reviews_generated",
  "reviews_copied",
  "google_redirects",
];

interface InboxReview {
  id: string;
  session_id: string;
  campaign_id: string;
  location_id: string;
  rating: number;
  submission_status: string;
  generation_status: "SUCCEEDED" | "FAILED" | null;
  generated_text: string | null;
  edited_text: string | null;
  services_selected: Array<{ service_id: string; slug: string; name: string; question_set_version_id: string }>;
  google_redirect: { copied: boolean; copied_at: string | null; redirected: boolean; redirected_at: string | null };
  created_at: string;
}
interface InboxFeedback {
  id: string;
  session_id: string;
  campaign_id: string;
  location_id: string;
  rating: number;
  submission_status: string;
  feedback_text: string;
  created_at: string;
}

/** GAP-5: fixed niche/service catalog. `n-1` matches `seedBusiness`'s
 * `niche_id` so existing (pre-GAP-5) scenarios keep working unchanged. */
const CATALOG = {
  niches: [
    {
      id: "n-1",
      slug: "beauty-salon",
      name: "Beauty Salon",
      is_active: true,
      services: [
        { id: "s-1", slug: "haircut", name: "Haircut", description: "Cut & style", position: 0, is_active: true },
        { id: "s-2", slug: "colour", name: "Colour", description: null, position: 1, is_active: true },
      ],
    },
    {
      id: "n-2",
      slug: "restaurant",
      name: "Restaurant",
      is_active: true,
      services: [],
    },
  ],
};

export class ReviewOwnerMock {
  businesses: Business[] = [];
  locations: Location[] = [];
  campaigns: Campaign[] = [];
  contextVersions: Array<Record<string, unknown>> = [];
  /** keyed by `${businessId}:${serviceId}` */
  drafts: Record<string, DraftVersion[]> = {};
  /** GAP-3: seeded/collected owner activity. */
  reviews: InboxReview[] = [];
  feedback: InboxFeedback[] = [];
  seq = 0;

  constructor(opts: { seedBusiness?: boolean } = {}) {
    if (opts.seedBusiness) {
      this.businesses.push({
        id: "b-seed",
        name: "Bright Salon",
        description: "A salon",
        niche: "salon",
        niche_id: "n-1",
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      });
    }
  }

  private id(prefix: string) {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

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
    const q = url.searchParams;
    let body: Record<string, unknown> = {};
    try {
      body = req.postDataJSON() ?? {};
    } catch {
      /* GET */
    }
    const json = (status: number, payload: string) =>
      route.fulfill({ status, contentType: "application/json", body: payload });

    // ---- auth / shell ----
    if (p === "/auth/refresh" && m === "POST")
      return json(200, ok({ access_token: FAR_FUTURE_JWT, refresh_token: "e2e-refresh" }));
    if (p === "/auth/me")
      return json(200, ok({ id: "u-1", name: "Owner One", email: "owner@example.com", email_verified: true, phone_verified: true }));
    if (p.startsWith("/notifications")) {
      if (p === "/notifications/unread-count") return json(200, ok({ count: 0 }));
      return json(200, ok([]));
    }
    if (p === "/usage/summary") return json(200, ok({ plan: null, limits: {}, usage: {} }));

    // ---- businesses ----
    if (p === "/review/businesses" && m === "GET") return json(200, ok(this.businesses));
    if (p === "/review/businesses" && m === "POST") {
      const biz: Business = {
        id: this.id("b"),
        name: String(body.name),
        description: (body.description as string) ?? null,
        niche: (body.niche as string) ?? null,
        niche_id: (body.niche_id as string) ?? null,
        is_active: true,
        created_at: NOW,
        updated_at: NOW,
      };
      this.businesses.push(biz);
      return json(200, ok(biz, "Business created"));
    }
    const bMatch = p.match(/^\/review\/businesses\/([^/]+)$/);
    if (bMatch) {
      const biz = this.businesses.find((b) => b.id === bMatch[1]);
      if (!biz) return json(404, err("Business not found", "NOT_FOUND"));
      if (m === "GET") return json(200, ok(biz));
      if (m === "PATCH") {
        Object.assign(biz, body, { updated_at: NOW });
        return json(200, ok(biz, "Business updated"));
      }
      if (m === "DELETE") {
        this.businesses = this.businesses.filter((b) => b.id !== biz.id);
        return json(200, ok(null, "Business deleted"));
      }
    }

    // ---- services (adopt-list) ----
    const svcMatch = p.match(/^\/review\/businesses\/([^/]+)\/services$/);
    if (svcMatch) {
      const biz = this.businesses.find((b) => b.id === svcMatch[1]);
      if (!biz) return json(404, err("not found", "NOT_FOUND"));
      const services = biz.niche_id
        ? [
            { id: "s-1", slug: "haircut", name: "Haircut", description: "Cut & style", position: 0, is_enabled: true },
            { id: "s-2", slug: "colour", name: "Colour", description: null, position: 1, is_enabled: false },
          ]
        : [];
      if (m === "GET") return json(200, ok({ niche_id: biz.niche_id, services }));
      if (m === "PUT") {
        const enabled = new Set((body.enabled_service_ids as string[]) ?? []);
        return json(200, ok({ niche_id: biz.niche_id, services: services.map((s) => ({ ...s, is_enabled: enabled.has(s.id) })) }));
      }
    }

    // ---- context ----
    const ctxMatch = p.match(/^\/review\/businesses\/([^/]+)\/context$/);
    if (ctxMatch) {
      if (m === "GET")
        return json(
          200,
          ok({
            versions: this.contextVersions,
            active_owner: this.contextVersions.find((v) => v.is_active && v.source === "BUSINESS_OWNER") ?? null,
            active_super_admin: null,
          }),
        );
      if (m === "POST") {
        this.contextVersions.forEach((v) => (v.is_active = false));
        const v = {
          id: this.id("v"),
          business_id: ctxMatch[1],
          source: "BUSINESS_OWNER",
          version: this.contextVersions.length + 1,
          is_active: true,
          brand_tone: (body.brand_tone as string) ?? null,
          language: (body.language as string) ?? "en",
          preferred_terminology: body.preferred_terminology ?? null,
          services: body.services ?? null,
          products: body.products ?? null,
          areas_served: body.areas_served ?? null,
          emphasize: body.emphasize ?? null,
          avoid: body.avoid ?? null,
          seo_keywords: body.seo_keywords ?? null,
          review_writing_preferences: (body.review_writing_preferences as string) ?? null,
          additional_instructions: (body.additional_instructions as string) ?? null,
          created_by_user_id: "u-1",
          created_by_admin_id: null,
          created_at: NOW,
          updated_at: NOW,
        };
        this.contextVersions.push(v);
        return json(200, ok(v));
      }
    }
    const ctxActivate = p.match(/^\/review\/businesses\/[^/]+\/context\/([^/]+)\/activate$/);
    if (ctxActivate && m === "POST") {
      this.contextVersions.forEach((v) => (v.is_active = v.id === ctxActivate[1]));
      return json(200, ok(this.contextVersions.find((v) => v.id === ctxActivate[1])));
    }

    // ---- analytics (O-01 tiles + O-10 full screen) ----
    if (p.startsWith("/review/analytics/")) return this.analytics(p, q, json);

    // ---- catalog discovery (GAP-5) ----
    if (p === "/review/catalog" && m === "GET") {
      const includeInactive = q.get("include_inactive") === "true";
      const niches = includeInactive ? CATALOG.niches : CATALOG.niches.filter((n) => n.is_active);
      return json(200, ok({ niches }));
    }

    // ---- owner inbox (GAP-3) ----
    if ((p === "/review/reviews" || p === "/review/feedback") && m === "GET") {
      return this.inbox(p, q, json);
    }

    // ---- published questionnaire (GAP-4) ----
    const liveQ = p.match(/^\/review\/businesses\/([^/]+)\/services\/([^/]+)\/questionnaire$/);
    if (liveQ && m === "GET") {
      const [, bId, sId] = liveQ;
      const list = this.drafts[`${bId}:${sId}`] ?? [];
      const published = list.find((d) => d.status === "PUBLISHED");
      if (!published) return json(404, err("No published questionnaire for this service yet", "NOT_FOUND"));
      return json(
        200,
        ok({
          id: published.id,
          version: published.version,
          status: published.status,
          is_business_override: true,
          published_at: NOW,
          question_count: published.questions.length,
          questions: published.questions,
        }),
      );
    }

    // ---- locations ----
    const locList = p.match(/^\/review\/businesses\/([^/]+)\/locations$/);
    if (locList) {
      if (m === "GET") return json(200, ok(this.locations.filter((l) => l.business_id === locList[1])));
      if (m === "POST") {
        const loc: Location = {
          id: this.id("loc"),
          business_id: locList[1],
          name: String(body.name),
          address: (body.address as string) ?? null,
          area_served: (body.area_served as string) ?? null,
          google_review_url: (body.google_review_url as string) ?? null,
          is_active: true,
          created_at: NOW,
          updated_at: NOW,
        };
        this.locations.push(loc);
        return json(200, ok(loc, "created"));
      }
    }
    const locOne = p.match(/^\/review\/locations\/([^/]+)$/);
    if (locOne) {
      const loc = this.locations.find((l) => l.id === locOne[1]);
      if (!loc) return json(404, err("Location not found", "NOT_FOUND"));
      if (m === "GET") return json(200, ok(loc));
      if (m === "PATCH") {
        Object.assign(loc, body, { updated_at: NOW });
        return json(200, ok(loc));
      }
      if (m === "DELETE") {
        this.locations = this.locations.filter((l) => l.id !== loc.id);
        return json(200, ok(null, "deleted"));
      }
    }

    // ---- campaigns ----
    const campList = p.match(/^\/review\/locations\/([^/]+)\/campaigns$/);
    if (campList) {
      if (m === "GET") return json(200, ok(this.campaigns.filter((c) => c.location_id === campList[1])));
      if (m === "POST") {
        const token = this.id("tok");
        const c: Campaign = {
          id: this.id("c"),
          location_id: campList[1],
          name: String(body.name),
          campaign_type: (body.campaign_type as string) ?? "OTHER",
          public_token: token,
          public_review_url: `https://sendlo.one/r/${token}`,
          google_review_url: (body.google_review_url as string) ?? null,
          effective_google_review_url: (body.google_review_url as string) ?? "https://g.page/r/loc-default",
          is_active: true,
          settings: {},
          created_at: NOW,
          updated_at: NOW,
        };
        this.campaigns.push(c);
        return json(200, ok(c, "Campaign created"));
      }
    }
    const campQr = p.match(/^\/review\/campaigns\/([^/]+)\/qr$/);
    if (campQr && m === "GET") {
      const fmt = q.get("format") ?? "png";
      if (fmt === "svg")
        return route.fulfill({ status: 200, contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg'/>" });
      // 1x1 PNG
      const png = Buffer.from(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c626001000000050001a5f645400000000049454e44ae426082",
        "hex",
      );
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    const campAction = p.match(/^\/review\/campaigns\/([^/]+)\/(activate|deactivate)$/);
    if (campAction && m === "POST") {
      const c = this.campaigns.find((x) => x.id === campAction[1]);
      if (!c) return json(404, err("not found", "NOT_FOUND"));
      c.is_active = campAction[2] === "activate";
      return json(200, ok(c));
    }
    const campOne = p.match(/^\/review\/campaigns\/([^/]+)$/);
    if (campOne) {
      const c = this.campaigns.find((x) => x.id === campOne[1]);
      if (!c) return json(404, err("Campaign not found", "NOT_FOUND"));
      if (m === "GET") return json(200, ok(c));
      if (m === "PATCH") {
        Object.assign(c, body, { updated_at: NOW });
        return json(200, ok(c, "Campaign updated"));
      }
      if (m === "DELETE") {
        this.campaigns = this.campaigns.filter((x) => x.id !== c.id);
        return json(200, ok(null, "deleted"));
      }
    }

    // ---- questionnaire drafts (O-07 / O-08) ----
    const qdList = p.match(/^\/review\/businesses\/([^/]+)\/services\/([^/]+)\/questionnaire-drafts$/);
    if (qdList) {
      const [, bId, sId] = qdList;
      const key = `${bId}:${sId}`;
      const biz = this.businesses.find((b) => b.id === bId);
      if (!biz) return json(404, err("Business not found", "NOT_FOUND"));
      if (m === "GET") {
        const drafts = (this.drafts[key] ?? [])
          .filter((d) => d.status === "DRAFT")
          .map((d) => this.draftSummary(d));
        return json(200, ok({ drafts }));
      }
      if (m === "POST") {
        if (!biz.niche_id)
          return json(409, err("Set the business niche before generating a questionnaire", "CONFLICT"));
        const list = (this.drafts[key] ??= []);
        const version = list.length + 1;
        const objective = (body.objective as string) ?? null;
        const d: DraftVersion = {
          id: this.id("qv"),
          question_set_id: `qs-${sId}`,
          business_id: bId,
          service_id: sId,
          version,
          status: "DRAFT",
          generated_by: "AI",
          generation_provider: "stub",
          generation_model: "stub-questionnaire-v1",
          generation_input_hash: "hash-" + version,
          source_version_id: list.find((x) => x.status === "PUBLISHED")?.id ?? null,
          generation_input_snapshot: { objective },
          generation_prompt_tokens: 120,
          generation_completion_tokens: 80,
          generated_at: NOW,
          created_at: NOW,
          questions: [
            {
              id: this.id("qq"),
              kind: "SINGLE_SELECT",
              prompt: "How was your overall experience?",
              position: 0,
              is_required: true,
              max_length: null,
              options: [
                { id: "o1", value: "great", label: "Great", position: 0 },
                { id: "o2", value: "ok", label: "OK", position: 1 },
              ],
            },
            {
              id: this.id("qq"),
              kind: "TEXT",
              prompt: objective ? `Tell us more (${objective})` : "Anything else you'd like to add?",
              position: 1,
              is_required: false,
              max_length: 500,
              options: [],
            },
          ],
        };
        list.push(d);
        return json(200, ok(this.draftResponse(d), "Questionnaire draft generated"));
      }
    }

    const qdOne = p.match(
      /^\/review\/businesses\/([^/]+)\/services\/([^/]+)\/questionnaire-drafts\/([^/]+)$/,
    );
    if (qdOne && m === "GET") {
      const [, bId, sId, vId] = qdOne;
      const d = (this.drafts[`${bId}:${sId}`] ?? []).find((x) => x.id === vId);
      if (!d) return json(404, err("Questionnaire draft not found", "NOT_FOUND"));
      return json(200, ok(this.draftResponse(d)));
    }

    const qdAction = p.match(
      /^\/review\/businesses\/([^/]+)\/services\/([^/]+)\/questionnaire-drafts\/([^/]+)\/(publish|discard)$/,
    );
    if (qdAction && m === "POST") {
      const [, bId, sId, vId, action] = qdAction;
      const list = this.drafts[`${bId}:${sId}`] ?? [];
      const d = list.find((x) => x.id === vId);
      if (!d) return json(404, err("Questionnaire draft not found", "NOT_FOUND"));
      if (d.status !== "DRAFT")
        return json(409, err(`Only a draft version can be ${action}ed`, "CONFLICT"));
      if (action === "publish") {
        if (d.questions.length === 0) return json(422, err("This draft has no questions", "VALIDATION"));
        const prev = list.find((x) => x.status === "PUBLISHED");
        if (prev) prev.status = "ARCHIVED";
        d.status = "PUBLISHED";
        return json(
          200,
          ok(
            {
              question_set_version_id: d.id,
              version: d.version,
              status: "PUBLISHED",
              published_at: NOW,
              previous_version_id: prev?.id ?? null,
            },
            "Questionnaire published",
          ),
        );
      }
      d.status = "ARCHIVED";
      return json(200, ok({ question_set_version_id: d.id, status: "ARCHIVED" }, "Draft discarded"));
    }

    // ---- fallback: empty success for any other GET, 404 otherwise ----
    if (m === "GET") return json(200, ok(null));
    return json(404, err(`unmocked ${m} ${p}`, "NOT_FOUND"));
  }

  private inbox(p: string, q: URLSearchParams, json: (status: number, payload: string) => unknown) {
    const businessId = q.get("business_id");
    if (!businessId) return json(422, err("business_id is required", "VALIDATION"));
    const biz = this.businesses.find((b) => b.id === businessId);
    if (!biz) return json(404, err("Business not found", "NOT_FOUND"));

    const isReviews = p === "/review/reviews";
    const rating = q.get("rating") ? Number(q.get("rating")) : undefined;
    if (rating !== undefined) {
      const domain = isReviews ? [4, 5] : [1, 2, 3];
      if (!domain.includes(rating)) {
        return json(422, err(`rating must be one of: ${domain.join(", ")}`, "VALIDATION"));
      }
    }
    const campaignId = q.get("campaign_id") ?? undefined;
    const locationId = q.get("location_id") ?? undefined;
    const page = Number(q.get("page") ?? "1");
    const pageSize = Number(q.get("page_size") ?? "25");

    const source: Array<InboxReview | InboxFeedback> = isReviews ? this.reviews : this.feedback;
    const filtered = source.filter(
      (item) =>
        (!campaignId || item.campaign_id === campaignId) &&
        (!locationId || item.location_id === locationId) &&
        (rating === undefined || item.rating === rating),
    );
    filtered.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const pageItems = filtered.slice(start, start + pageSize);
    return json(200, okPaged(pageItems, page, pageSize, total));
  }

  private draftSummary(d: DraftVersion) {
    const { questions: _q, ...rest } = d;
    void _q;
    return rest;
  }

  private draftResponse(d: DraftVersion) {
    return { ...d, question_count: d.questions.length };
  }

  private analytics(
    p: string,
    q: URLSearchParams,
    json: (status: number, payload: string) => unknown,
  ) {
    const kind = p.replace("/review/analytics/", "");
    const from = "2026-01-01";
    const to = "2026-01-07";
    const period = q.get("period");
    if (period === "custom") {
      const df = q.get("date_from");
      const dt = q.get("date_to");
      if (df && dt) {
        const days = Math.floor((Date.parse(dt) - Date.parse(df)) / 86_400_000) + 1;
        if (days > 366) return json(422, err("Date range must be 366 days or fewer", "VALIDATION"));
      }
    }

    if (kind === "overview") {
      return json(
        200,
        ok({
          date_from: from,
          date_to: to,
          campaigns_in_scope: this.campaigns.length,
          totals: {
            sessions_started: 40,
            rating_selected: 34,
            rated_positive: 30,
            service_selected: 28,
            questionnaire_completed: 24,
            reviews_collected: 12,
            reviews_generated: 9,
            reviews_copied: 7,
            google_redirected: 5,
            private_feedback_submitted: 3,
          },
          conversions: {
            rating_to_positive: { numerator: 30, denominator: 34, pct: 88.2 },
            questionnaire_completed_to_collected: { numerator: 12, denominator: 24, pct: 50 },
            overall: { numerator: 5, denominator: 40, pct: 12.5 },
          },
          deltas_vs_previous_period: { sessions_started: 25, reviews_copied: -10, google_redirected: null },
        }),
      );
    }
    if (kind === "funnel") {
      const stages = [
        ["sessions_started", "Sessions started", 40, null],
        ["rating_selected", "Rating selected", 34, 85],
        ["rated_positive", "Rated 4-5 (Google route)", 30, 88.2],
        ["service_selected", "Service selected", 28, 93.3],
        ["questionnaire_completed", "Questionnaire completed", 24, 85.7],
        ["reviews_collected", "Review words submitted", 12, 50],
        ["reviews_generated", "AI review generated", 9, 75],
        ["reviews_copied", "Review copied", 7, 77.8],
        ["google_redirected", "Continued to Google", 5, 71.4],
      ].map(([key, label, count, step_conversion_pct]) => ({ key, label, count, step_conversion_pct }));
      return json(200, ok({ date_from: from, date_to: to, stages, overall_conversion_pct: 12.5 }));
    }
    if (kind === "campaigns") {
      const src =
        this.campaigns.length > 0
          ? this.campaigns.map((c) => ({ id: c.id, name: c.name, type: c.campaign_type, active: c.is_active }))
          : [
              { id: "c-a", name: "Front desk", type: "RECEPTION", active: true },
              { id: "c-b", name: "Billing", type: "BILLING", active: false },
            ];
      return json(
        200,
        ok({
          date_from: from,
          date_to: to,
          campaigns: src.map((c, i) => ({
            campaign_id: c.id,
            campaign_name: c.name,
            campaign_type: c.type,
            is_active: c.active,
            sessions_started: 20 - i * 5,
            questionnaire_completed: 12 - i,
            reviews_collected: 8,
            reviews_generated: 6,
            reviews_copied: 4,
            google_redirects: 3,
            redirect_conversion_pct: 75,
          })),
        }),
      );
    }
    if (kind === "timeseries") {
      const metric = q.get("metric") ?? "";
      if (!TIMESERIES_METRICS.includes(metric))
        return json(
          422,
          err(`metric must be one of: ${[...TIMESERIES_METRICS].sort().join(", ")}`, "VALIDATION"),
        );
      return json(
        200,
        ok({
          metric,
          granularity: "day",
          date_from: from,
          date_to: to,
          points: [
            { date: "2026-01-01", value: 4 },
            { date: "2026-01-02", value: 7 },
            { date: "2026-01-03", value: 3 },
            { date: "2026-01-04", value: 9 },
            { date: "2026-01-05", value: 6 },
            { date: "2026-01-06", value: 8 },
            { date: "2026-01-07", value: 3 },
          ],
        }),
      );
    }
    if (kind === "ratings") {
      return json(
        200,
        ok({
          date_from: from,
          date_to: to,
          distribution: { "1": 1, "2": 1, "3": 2, "4": 10, "5": 20 },
          total: 34,
          positive: 30,
          negative: 4,
          positive_pct: 88.2,
          average: 4.4,
        }),
      );
    }
    if (kind === "services") {
      return json(
        200,
        ok({
          date_from: from,
          date_to: to,
          services: [
            {
              service_id: "s-1",
              service_slug: "haircut",
              service_name: "Haircut",
              times_selected: 22,
              sessions_completed: 14,
              reviews_generated: 8,
              reviews_copied: 5,
            },
          ],
        }),
      );
    }
    return json(404, err(`unmocked analytics ${kind}`, "NOT_FOUND"));
  }
}
