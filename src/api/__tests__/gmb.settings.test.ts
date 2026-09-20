import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";

vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { gmb } from "@/api/gmb";
import { makeAutomation, makeContext } from "@/test/gmb-test-utils";
import type { GmbAutomationSettingsInput } from "@/types/gmb";

const BASE = "http://gmb.test/api/v1";
const env = <T,>(data: T) => ({ success: true, message: "ok", data, errors: [], metadata: null });

/** Captures the exact JSON text that went over the wire, so omitted-vs-null is checked for real. */
function captureRaw(path: string, respond: unknown) {
  const seen: { raw: string; method: string; auth: string | null } = { raw: "", method: "", auth: null };
  server.use(
    http.put(`${BASE}${path}`, async ({ request }) => {
      seen.raw = await request.text();
      seen.method = request.method;
      seen.auth = request.headers.get("Authorization");
      return HttpResponse.json(env(respond));
    }),
  );
  return seen;
}

describe("api/gmb — business context", () => {
  it("GET returns the saved context", async () => {
    server.use(http.get(`${BASE}/gmb/locations/loc-1/context`, () => HttpResponse.json(env(makeContext()))));
    expect(await gmb.getBusinessContext("loc-1")).toEqual(makeContext());
  });

  it("GET with nothing saved resolves to null (a 200, not an error)", async () => {
    server.use(http.get(`${BASE}/gmb/locations/loc-1/context`, () => HttpResponse.json(env(null))));
    expect(await gmb.getBusinessContext("loc-1")).toBeNull();
  });

  it("PUT sends only the keys given — omitted and undefined keys are NOT on the wire", async () => {
    const seen = captureRaw("/gmb/locations/loc-1/context", makeContext());
    await gmb.updateBusinessContext("loc-1", { business_name: "New", category: undefined });
    expect(seen.method).toBe("PUT");
    expect(seen.auth).toBe("Bearer test-access-token");
    expect(JSON.parse(seen.raw)).toEqual({ business_name: "New" });
    expect(seen.raw).not.toContain("category");
    expect(seen.raw).not.toContain("null");
  });

  it("PUT preserves an explicit null (clear) and arrays exactly", async () => {
    const seen = captureRaw("/gmb/locations/loc-1/context", makeContext());
    await gmb.updateBusinessContext("loc-1", { sign_off: null, forbidden_topics: ["a", "b"], preferred_phrases: null });
    const body = JSON.parse(seen.raw);
    expect(body).toEqual({ sign_off: null, forbidden_topics: ["a", "b"], preferred_phrases: null });
    expect("sign_off" in body).toBe(true);
  });

  it("PUT with only an explicit null transmits that null and nothing else", async () => {
    const seen = captureRaw("/gmb/locations/loc-1/context", makeContext());
    await gmb.updateBusinessContext("loc-1", { description: null });
    expect(seen.raw).toBe('{"description":null}');
  });
});

describe("api/gmb — automation settings", () => {
  it("GET returns the settings", async () => {
    server.use(http.get(`${BASE}/gmb/locations/loc-1/automation`, () => HttpResponse.json(env(makeAutomation()))));
    expect(await gmb.getAutomationSettings("loc-1")).toEqual(makeAutomation());
  });

  it("PUT sends the complete object — all three fields, exactly", async () => {
    const seen = captureRaw("/gmb/locations/loc-1/automation", makeAutomation());
    await gmb.updateAutomationSettings("loc-1", {
      status: "AUTOMATION_DISABLED",
      auto_reply_min_rating: 2,
      auto_reply_max_rating: 4,
    });
    expect(seen.method).toBe("PUT");
    expect(JSON.parse(seen.raw)).toEqual({
      status: "AUTOMATION_DISABLED",
      auto_reply_min_rating: 2,
      auto_reply_max_rating: 4,
    });
  });

  it("strips unknown keys (the endpoint forbids extras)", async () => {
    const seen = captureRaw("/gmb/locations/loc-1/automation", makeAutomation());
    const withExtra = { ...makeAutomation(), gmb_location_id: "loc-1" } as unknown as GmbAutomationSettingsInput;
    await gmb.updateAutomationSettings("loc-1", withExtra);
    expect(Object.keys(JSON.parse(seen.raw)).sort()).toEqual(["auto_reply_max_rating", "auto_reply_min_rating", "status"]);
  });

  it.each([
    ["an empty object", {}],
    ["only status", { status: "AUTOMATION_ENABLED" }],
    ["a missing max", { status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3 }],
    ["a null rating", { status: "AUTOMATION_ENABLED", auto_reply_min_rating: null, auto_reply_max_rating: 5 }],
    ["undefined", undefined],
  ])("REFUSES to send %s — no request reaches the network", async (_label, bad) => {
    let requests = 0;
    server.use(
      http.put(`${BASE}/gmb/locations/loc-1/automation`, () => {
        requests++;
        return HttpResponse.json(env(makeAutomation()));
      }),
    );
    await expect(gmb.updateAutomationSettings("loc-1", bad as never)).rejects.toThrow(/must include/i);
    expect(requests).toBe(0);
  });
});
