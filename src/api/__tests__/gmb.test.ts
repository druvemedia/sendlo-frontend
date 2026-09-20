import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";

// Isolate the endpoint layer from the JWT refresh machinery — these tests only assert
// URL / method / body / envelope-unwrap wiring, mirroring src/api/__tests__/review.test.ts.
vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { gmb } from "@/api/gmb";
import type { GmbAccount, GmbLocation } from "@/types/gmb";

// Matches vitest.config.ts `NEXT_PUBLIC_GMB_API_URL`.
const BASE = "http://gmb.test/api/v1";

function envelope<T>(data: T) {
  return {
    success: true,
    message: "ok",
    data,
    errors: [],
    metadata: { request_id: "req-1", page: null, page_size: null, total: null },
  };
}

const account: GmbAccount = {
  id: "acc-1",
  google_user_id: "google-sub-1",
  email: "owner@business.com",
  connected: true,
  token_expires_at: "2026-09-20T15:00:00+00:00",
  created_at: "2026-09-01T10:00:00+00:00",
};

const location: GmbLocation = {
  id: "loc-1",
  gmb_account_id: "acc-1",
  google_location_resource: "accounts/123/locations/456",
  display_name: "Acme Coffee",
  address: "1 Main St, Springfield",
  is_verified: true,
  enabled: false,
  last_synced_at: null,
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
};

describe("api/gmb — endpoint layer (Checkpoint 1: accounts + locations only)", () => {
  it("POST /gmb/oauth/connect sends the JSON body and attaches the bearer token", async () => {
    let seenBody: unknown;
    let seenAuth: string | null = null;
    server.use(
      http.post(`${BASE}/gmb/oauth/connect`, async ({ request }) => {
        seenBody = await request.json();
        seenAuth = request.headers.get("Authorization");
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?x" }));
      }),
    );

    const result = await gmb.connectOauth({ platform: "web" });
    expect(seenBody).toEqual({ platform: "web" });
    expect(seenAuth).toBe("Bearer test-access-token");
    expect(result.authorization_url).toContain("accounts.google.com");
  });

  it("POST /gmb/oauth/connect with no argument sends no body — server defaults platform to web", async () => {
    let hadBody = true;
    server.use(
      http.post(`${BASE}/gmb/oauth/connect`, async ({ request }) => {
        const text = await request.text();
        hadBody = text.length > 0;
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?x" }));
      }),
    );

    await gmb.connectOauth();
    expect(hadBody).toBe(false);
  });

  it("GET /gmb/accounts unwraps the envelope to the account list", async () => {
    server.use(http.get(`${BASE}/gmb/accounts`, () => HttpResponse.json(envelope([account]))));

    const list = await gmb.listAccounts();
    expect(list).toEqual([account]);
  });

  it("POST /gmb/accounts/{id}/disconnect uses POST with no body", async () => {
    let method = "";
    let hadBody = true;
    server.use(
      http.post(`${BASE}/gmb/accounts/acc-1/disconnect`, async ({ request }) => {
        method = request.method;
        hadBody = (await request.text()).length > 0;
        // The real backend's disconnect is bodyless: `data: null` plus only a message.
        return HttpResponse.json({ ...envelope(null), message: "Google account disconnected" });
      }),
    );

    const result = await gmb.disconnectAccount("acc-1");
    expect(method).toBe("POST");
    expect(hadBody).toBe(false);
    expect(result).toBeNull();
  });

  it("GET /gmb/accounts/{id}/locations returns the discovered location list", async () => {
    server.use(
      http.get(`${BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([location]))),
    );

    const list = await gmb.listLocations("acc-1");
    expect(list).toEqual([location]);
  });

  it("POST /gmb/locations/{id}/enable uses POST with no body and returns the updated location", async () => {
    let method = "";
    let hadBody = true;
    server.use(
      http.post(`${BASE}/gmb/locations/loc-1/enable`, async ({ request }) => {
        method = request.method;
        hadBody = (await request.text()).length > 0;
        return HttpResponse.json(envelope({ ...location, enabled: true, profile_sync_status: "OK" }));
      }),
    );

    const result = await gmb.enableLocation("loc-1");
    expect(method).toBe("POST");
    expect(hadBody).toBe(false);
    expect(result.enabled).toBe(true);
  });

  it("POST /gmb/locations/{id}/disable uses POST with no body", async () => {
    let method = "";
    server.use(
      http.post(`${BASE}/gmb/locations/loc-1/disable`, ({ request }) => {
        method = request.method;
        return HttpResponse.json(envelope({ ...location, enabled: false }));
      }),
    );

    const result = await gmb.disableLocation("loc-1");
    expect(method).toBe("POST");
    expect(result.enabled).toBe(false);
  });
});
