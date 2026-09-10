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

const NOW = "2026-01-01T00:00:00Z";

export class ReviewOwnerMock {
  businesses: Business[] = [];
  locations: Location[] = [];
  campaigns: Campaign[] = [];
  contextVersions: Array<Record<string, unknown>> = [];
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

    // ---- analytics overview (O-01 tiles) ----
    if (p === "/review/analytics/overview")
      return json(
        200,
        ok({
          date_from: "2026-01-01",
          date_to: "2026-01-07",
          campaigns_in_scope: this.campaigns.length,
          totals: { sessions_started: 40, reviews_collected: 12, reviews_generated: 9, reviews_copied: 7, google_redirected: 5, private_feedback_submitted: 3 },
          conversions: { rating_to_positive: { numerator: 30, denominator: 40, pct: 75 }, overall: { numerator: 5, denominator: 40, pct: 12.5 } },
          deltas_vs_previous_period: {},
        }),
      );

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

    // ---- fallback: empty success for any other GET, 404 otherwise ----
    if (m === "GET") return json(200, ok(null));
    return json(404, err(`unmocked ${m} ${p}`, "NOT_FOUND"));
  }
}
