import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";

// Isolate the endpoint layer from the JWT refresh machinery — these tests only
// assert URL / method / query / body / envelope-unwrap wiring.
vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { review } from "@/api/review";

// Matches vitest.config.ts `NEXT_PUBLIC_REVIEW_API_URL`.
const BASE = "http://review.test/api/v1";

function envelope<T>(data: T) {
  return {
    success: true,
    message: "ok",
    data,
    errors: [],
    metadata: { request_id: "req-1", page: null, page_size: null, total: null },
  };
}

describe("api/review — console endpoint layer", () => {
  it("GET /review/businesses unwraps the envelope to the list", async () => {
    server.use(
      http.get(`${BASE}/review/businesses`, ({ request }) => {
        expect(request.headers.get("Authorization")).toBe("Bearer test-access-token");
        return HttpResponse.json(envelope([{ id: "b1", name: "Acme" }]));
      }),
    );

    const list = await review.listBusinesses();
    expect(list).toEqual([{ id: "b1", name: "Acme" }]);
  });

  it("POST /review/businesses sends the JSON body", async () => {
    let seen: unknown;
    server.use(
      http.post(`${BASE}/review/businesses`, async ({ request }) => {
        seen = await request.json();
        return HttpResponse.json(envelope({ id: "b2", name: "New Co" }));
      }),
    );

    const created = await review.createBusiness({ name: "New Co", niche: "salon" });
    expect(seen).toEqual({ name: "New Co", niche: "salon" });
    expect(created.id).toBe("b2");
  });

  it("PUT /review/businesses/{id}/services uses the PUT verb", async () => {
    let method = "";
    server.use(
      http.put(`${BASE}/review/businesses/b1/services`, async ({ request }) => {
        method = request.method;
        return HttpResponse.json(envelope({ niche_id: null, services: [] }));
      }),
    );

    await review.setServiceOfferings("b1", { enabled_service_ids: ["s1"] });
    expect(method).toBe("PUT");
  });

  it("GET campaign QR is fetched as a Blob via the responseType:'blob' branch", async () => {
    const bytes = new Uint8Array([60, 115, 118, 103, 62]); // "<svg>"
    server.use(
      http.get(`${BASE}/review/campaigns/c1/qr`, ({ request }) => {
        expect(new URL(request.url).searchParams.get("format")).toBe("svg");
        return HttpResponse.arrayBuffer(bytes.buffer, {
          status: 200,
          headers: { "Content-Type": "image/svg+xml" },
        });
      }),
    );

    const blob = await review.getCampaignQr("c1", "svg");
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toContain("image/svg+xml");
  });

  it("analytics timeseries forwards business_id + metric + scope as query params", async () => {
    let url = "";
    server.use(
      http.get(`${BASE}/review/analytics/timeseries`, ({ request }) => {
        url = request.url;
        return HttpResponse.json(
          envelope({
            metric: "reviews_collected",
            granularity: "day",
            date_from: "2026-01-01",
            date_to: "2026-01-07",
            points: [],
          }),
        );
      }),
    );

    await review.analyticsTimeseries({
      business_id: "b1",
      campaign_id: "c1",
      period: "last_7_days",
      metric: "reviews_collected",
    });

    const params = new URL(url).searchParams;
    expect(params.get("business_id")).toBe("b1");
    expect(params.get("campaign_id")).toBe("c1");
    expect(params.get("metric")).toBe("reviews_collected");
    expect(params.get("period")).toBe("last_7_days");
  });

  it("analytics campaigns omits campaign_id (unsupported by that route)", async () => {
    let url = "";
    server.use(
      http.get(`${BASE}/review/analytics/campaigns`, ({ request }) => {
        url = request.url;
        return HttpResponse.json(
          envelope({ date_from: "x", date_to: "y", campaigns: [] }),
        );
      }),
    );

    await review.analyticsCampaigns({
      business_id: "b1",
      campaign_id: "c1",
      location_id: "l1",
    });

    const params = new URL(url).searchParams;
    expect(params.get("business_id")).toBe("b1");
    expect(params.get("location_id")).toBe("l1");
    expect(params.has("campaign_id")).toBe(false);
  });
});
