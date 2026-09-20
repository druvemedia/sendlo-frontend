import { beforeEach, describe, expect, it } from "vitest";
import { gmb } from "@/api/gmb";
import { server } from "../../../test/msw/server";
import { modelHandlers } from "./mswAdapter";
import { GmbBackendModel } from "../../../e2e/gmbBackendModel";
import { setAuthenticated } from "../gmb-test-utils";

/**
 * STEP 14 A–E: contract-drift guards for the REAL `src/api/gmb.ts` functions, routed through the REAL
 * `src/services/interceptor.ts` into `GmbBackendModel` via MSW (`mswAdapter.ts`) — a genuine HTTP round trip, not a
 * name comparison. (F — the pageerror guard — is a browser-level concern; see `e2e/gmbContractDrift.spec.ts`.)
 */

let model: GmbBackendModel;

beforeEach(() => {
  setAuthenticated();
  model = new GmbBackendModel();
  model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
  model.seedReviews("loc-1", 1);
  model.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply", authorization: "Bearer t" });
  server.use(...modelHandlers(model));
});

describe("A. every src/api/gmb.ts endpoint has a mock handler", () => {
  it("calling all 25 functions never hits the model's 'unknown route' path", async () => {
    const calls: Array<() => Promise<unknown>> = [
      () => gmb.connectOauth(),
      () => gmb.listAccounts(),
      () => gmb.disconnectAccount("acc-1"),
      () => gmb.listLocations("acc-1"),
      () => gmb.enableLocation("loc-1"),
      () => gmb.disableLocation("loc-1"),
      () => gmb.getBusinessContext("loc-1"),
      () => gmb.updateBusinessContext("loc-1", { business_name: "Acme" }),
      () => gmb.getAutomationSettings("loc-1"),
      () => gmb.updateAutomationSettings("loc-1", { status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 }),
      () => gmb.listReviews("loc-1", 1, 20),
      () => gmb.getReview("rev-1"),
      () => gmb.syncReviews("loc-1"),
      () => gmb.generateReply("rev-1"),
      () => gmb.regenerateReply("rev-1"),
      () => gmb.getReplyStatus("rev-1"),
      () => gmb.updateReply("rev-1", "A perfectly good reply."),
      () => gmb.approveReply("rev-1"),
      () => gmb.publishReply("rev-1"),
      () => gmb.generatePost("loc-1", { post_type: "UPDATE" }),
      () => gmb.listPosts("loc-1", 1, 20),
      () => gmb.getPost("post-1"),
      () => gmb.updatePost("post-1", { title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null }),
      () => gmb.approvePost("post-1"),
      () => gmb.publishPost("post-1"),
    ];
    expect(calls).toHaveLength(25); // every function `src/api/gmb.ts` exports, one call each

    for (const call of calls) {
      await call().catch(() => undefined); // some legitimately 4xx (e.g. a second approve) — only routing matters here
    }
    const unrouted = model.violations.filter((v) => v.kind === "unknown_gmb_route");
    expect(unrouted, JSON.stringify(unrouted, null, 2)).toEqual([]);
    expect(model.log.length).toBeGreaterThanOrEqual(25);
  });
});

describe("B. request shapes match the observed backend schema", () => {
  it("publish and approve send NO body over real fetch (not just 'the function signature has no body param')", async () => {
    await gmb.approveReply("rev-1");
    await gmb.publishReply("rev-1");
    const approveRaw = model.requests(/POST \/gmb\/reviews\/rev-1\/reply\/approve/)[0]?.raw;
    const publishRaw = model.requests(/POST \/gmb\/reviews\/rev-1\/reply\/publish/)[0]?.raw;
    expect(approveRaw).toBe("");
    expect(publishRaw).toBe("");
    expect(model.violations.filter((v) => v.kind === "body_on_bodyless_endpoint")).toEqual([]);
  });

  it("updatePost always sends the complete five-key payload — never triggers the incomplete-PUT violation", async () => {
    await gmb.updatePost("post-1", { title: "T", body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null });
    expect(model.violations.filter((v) => v.kind === "incomplete_post_put")).toEqual([]);
  });

  it("updateAutomationSettings always sends the complete three-key payload — never triggers the incomplete-PUT violation", async () => {
    await gmb.updateAutomationSettings("loc-1", { status: "AUTOMATION_DISABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 2 });
    expect(model.violations.filter((v) => v.kind === "incomplete_automation_put")).toEqual([]);
  });

  it("the frontend never sends a forbidden control character (nothing in its own request bodies trips the recorder)", async () => {
    await gmb.updateReply("rev-1", "A perfectly ordinary reply.");
    expect(model.violations.filter((v) => v.kind === "control_characters_sent")).toEqual([]);
  });
});

describe("C. representative response envelopes have exactly the real top-level keys", () => {
  const ENVELOPE_KEYS = ["success", "message", "data", "errors", "metadata"].sort();

  it("a success envelope (listAccounts)", async () => {
    await gmb.listAccounts();
    // apiRequest unwraps to `.data`; read the raw envelope back through a direct model call to check its shape.
    const res = model.respond({ method: "GET", path: "/gmb/accounts", authorization: "Bearer t" });
    expect(Object.keys(res.body!).sort()).toEqual(ENVELOPE_KEYS);
  });

  it("a bodyless success envelope (disconnect)", () => {
    const res = model.respond({ method: "POST", path: "/gmb/accounts/acc-1/disconnect", authorization: "Bearer t" });
    expect(Object.keys(res.body!).sort()).toEqual(ENVELOPE_KEYS);
    expect(res.body!.data).toBeNull();
  });

  it("an error envelope (404)", () => {
    const res = model.respond({ method: "GET", path: "/gmb/reviews/missing", authorization: "Bearer t" });
    expect(Object.keys(res.body!).sort()).toEqual(ENVELOPE_KEYS);
    expect(res.body!.success).toBe(false);
  });

  it("a paginated envelope carries page/page_size/total in metadata", async () => {
    await gmb.listPosts("loc-1", 1, 20);
    const res = model.respond({ method: "GET", path: "/gmb/locations/loc-1/posts", authorization: "Bearer t" });
    expect(res.body!.metadata).toMatchObject({ page: 1, page_size: 20, total: expect.any(Number) });
  });
});

describe("D. frontend violations are recorded separately from backend behaviour, never by shaping the response", () => {
  it("the real frontend triggers ZERO violations across a full happy-path lifecycle", async () => {
    await gmb.connectOauth();
    await gmb.listAccounts();
    await gmb.listLocations("acc-1");
    await gmb.enableLocation("loc-1");
    await gmb.updateBusinessContext("loc-1", { business_name: "Acme" });
    await gmb.updateAutomationSettings("loc-1", { status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 });
    await gmb.generateReply("rev-1");
    await gmb.updateReply("rev-1", "Thanks so much for visiting!");
    await gmb.approveReply("rev-1");
    await gmb.publishReply("rev-1");
    await gmb.updatePost("post-1", { title: "T", body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null });
    await gmb.approvePost("post-1");
    await gmb.publishPost("post-1");

    expect(model.violations).toEqual([]);
  });
});

describe("E. the mock cannot accidentally answer an undocumented endpoint", () => {
  it("a made-up GMB path is refused, not silently 'handled'", () => {
    const res = model.respond({ method: "GET", path: "/gmb/does-not-exist", authorization: "Bearer t" });
    expect(res.status).toBe(404);
    expect(res.body!.success).toBe(false);
    expect(model.violations.some((v) => v.kind === "unknown_gmb_route" && v.path === "/gmb/does-not-exist")).toBe(true);
  });

  it("a request to a real production-shaped host outside /api/v1 is never something this suite would answer as GMB data", () => {
    // The Playwright adapter (e2e/gmbOwnerMock.ts) is what actually aborts these; at the model layer, the model
    // itself has no route for a bare non-/api/v1 path and would 404 it if asked, which is the correct fallback.
    const res = model.respond({ method: "GET", path: "/completely/unrelated", authorization: "Bearer t" });
    expect(res.status).toBe(404);
  });
});
