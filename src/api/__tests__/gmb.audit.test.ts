import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";

vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { gmb } from "@/api/gmb";
import { ApiError } from "@/services/error";
import { envelope, errorEnvelope, makeAudit, makeAuditFinding, makeRunningAudit } from "@/test/gmb-test-utils";

const BASE = "http://gmb.test/api/v1";

describe("GMB-AUDIT-1 endpoints", () => {
  it("createAudit POSTs exactly {location_id} and unwraps the 202 envelope", async () => {
    let body: unknown;
    let auth: string | null = null;
    server.use(
      http.post(`${BASE}/gmb/audits`, async ({ request }) => {
        body = await request.json();
        auth = request.headers.get("authorization");
        return HttpResponse.json(envelope({ ...makeRunningAudit("QUEUED"), created: true }, "Audit queued"), { status: 202 });
      }),
    );
    const result = await gmb.createAudit("loc-1");
    expect(body).toEqual({ location_id: "loc-1" });
    expect(Object.keys(body as object)).toEqual(["location_id"]);
    expect(auth).toBe("Bearer test-access-token");
    expect(result).toMatchObject({ id: "aud-1", status: "QUEUED", created: true });
  });

  it("createAudit surfaces the 409 code for the caller to branch on", async () => {
    server.use(
      http.post(`${BASE}/gmb/audits`, () =>
        HttpResponse.json(errorEnvelope("disconnected", [{ code: "ACCOUNT_DISCONNECTED", message: "x" }]), { status: 409 }),
      ),
    );
    const e = await gmb.createAudit("loc-1").catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).status).toBe(409);
    expect((e as ApiError).code).toBe("ACCOUNT_DISCONNECTED");
  });

  it("getAudit GETs /gmb/audits/{id}", async () => {
    let path = "";
    server.use(
      http.get(`${BASE}/gmb/audits/:id`, ({ request }) => {
        path = new URL(request.url).pathname;
        return HttpResponse.json(envelope(makeAudit()));
      }),
    );
    const audit = await gmb.getAudit("aud-1");
    expect(path).toBe("/api/v1/gmb/audits/aud-1");
    expect(audit.status).toBe("PARTIAL");
  });

  it("getAuditFindings sends only the filters it is given", async () => {
    const urls: string[] = [];
    server.use(
      http.get(`${BASE}/gmb/audits/:id/findings`, ({ request }) => {
        urls.push(new URL(request.url).search);
        return HttpResponse.json(envelope({ audit_id: "aud-1", status: "PARTIAL", count: 1, findings: [makeAuditFinding()] }));
      }),
    );
    await gmb.getAuditFindings("aud-1");
    await gmb.getAuditFindings("aud-1", { outcome: "FAIL" });
    await gmb.getAuditFindings("aud-1", { outcome: "PASS", domain: "PHOTOS" });
    expect(urls).toEqual(["", "?outcome=FAIL", "?domain=PHOTOS&outcome=PASS"]);
  });
});
