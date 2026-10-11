import { beforeEach, describe, expect, it } from "vitest";
import { gmb } from "@/api/gmb";
import { server } from "../../../test/msw/server";
import { modelHandlers } from "./mswAdapter";
import { CONSENT_TEXT_VERSION, GmbBackendModel } from "../../../e2e/gmbBackendModel";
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
  // GMB-10H-1: a schedule/series/occurrence to exercise below — a 404 for a missing id is not an
  // `unknown_gmb_route` violation, but seeding keeps this beforeEach consistent with the rest of the
  // file's own convention (every resource a call below needs already exists).
  model.seedSchedule({ id: "sched-1", post_id: "post-1" });
  model.seedSeries({ id: "series-1", gmb_location_id: "loc-1" });
  model.seedOccurrence({ id: "occ-1", series_id: "series-1" });
  server.use(...modelHandlers(model));
});

describe("A. every src/api/gmb.ts endpoint has a mock handler", () => {
  it("calling 40 of the 41 functions never hits the model's 'unknown route' path", async () => {
    // GMB-10H-1: `uploadLocationLogo` is deliberately EXCLUDED from this array — see "F" below for why
    // and how its route is proven instead. Every OTHER function is exercised here exactly as before.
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
      // GMB-10H-1: these two were always exported by `src/api/gmb.ts` (GMB-9D) but were missing from
      // this list entirely — a pre-existing blind spot in the tripwire, closed here while extending it.
      () => gmb.grantAutomationConsent("loc-1", { consent_text_version: CONSENT_TEXT_VERSION }),
      () => gmb.revokeAutomationConsent("loc-1"),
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
      // GMB-10F: one-time scheduling.
      () => gmb.createSchedule("post-1", { scheduled_for_local: "2026-09-25T09:00" }),
      () => gmb.reschedulePost("post-1", { scheduled_for_local: "2026-09-25T10:00", version: 1 }),
      () => gmb.cancelSchedule("post-1"),
      // GMB-10G: recurring post series.
      () => gmb.createPostSeries("loc-1", { frequency_unit: "DAY", interval: 1, weekdays: [], local_time: "09:00", start_date: "2026-09-20" }),
      () => gmb.listPostSeries("loc-1", 1, 20),
      () => gmb.getPostSeries("series-1"),
      () => gmb.updatePostSeries("series-1", { version: 1, local_time: "10:00" }),
      () => gmb.pausePostSeries("series-1"),
      () => gmb.resumePostSeries("series-1"),
      () => gmb.listSeriesOccurrences("series-1", 1, 20),
      () => gmb.skipOccurrence("series-1", "occ-1"),
      () => gmb.cancelPostSeries("series-1"),
      // GMB-10D.2: owner logo — `deleteLocationLogo` only; see "F" below for `uploadLocationLogo`.
      () => gmb.deleteLocationLogo("loc-1"),
      // GMB-AUDIT-4: audit history + report download.
      () => gmb.listAudits({ locationId: "loc-1", page: 1, pageSize: 10 }),
      () => gmb.downloadAuditReport("aud-1"),
      // GMB-AUDIT-5: Action Center + recurring audits.
      () => gmb.listActions({ locationId: "loc-1", view: "open", page: 1, pageSize: 10 }),
      () => gmb.getActionSummary("loc-1"),
      () => gmb.getAction("act-1"),
      () => gmb.updateActionStatus("act-1", { status: "IN_PROGRESS" }),
      () => gmb.getAuditScheduleOptions(),
      () => gmb.getLocationAuditSchedule("loc-1"),
      () => gmb.createAuditSchedule("loc-1", { interval_weeks: 1, weekday: "MON", local_time: "09:00", time_zone: "UTC" }),
      () => gmb.updateAuditSchedule("sch-1", { interval_weeks: 2, weekday: "TUE", local_time: "10:00", time_zone: "UTC" }),
      () => gmb.pauseAuditSchedule("sch-1"),
      () => gmb.resumeAuditSchedule("sch-1"),
      () => gmb.cancelAuditSchedule("sch-1"),
    ];
    expect(calls).toHaveLength(53); // the listed functions (`uploadLocationLogo` is proven separately in "F")

    for (const call of calls) {
      await call().catch(() => undefined); // some legitimately 4xx (e.g. a second approve) — only routing matters here
    }
    const unrouted = model.violations.filter((v) => v.kind === "unknown_gmb_route");
    expect(unrouted, JSON.stringify(unrouted, null, 2)).toEqual([]);
    expect(model.log.length).toBeGreaterThanOrEqual(40);
  });
});

describe("F. uploadLocationLogo's route, proven without a real fetch+FormData round trip", () => {
  /**
   * GMB-10H-1 finding: `fetch(..., { body: new FormData() })` carrying a real `Blob`/`File` part never
   * resolves in THIS project's test stack (msw@2.15 intercepting fetch under vitest's `jsdom` environment
   * — reproduced with a MINIMAL fetch+FormData+Blob call through `msw/node`, no `gmb.ts`/model code
   * involved at all: a FormData body with only string fields resolves instantly, one with any
   * Blob/File part hangs forever). This is a pre-existing test-INFRASTRUCTURE gap, not a contract bug —
   * `gmb.uploadLocationLogo` itself is exercised live by every OTHER test file's mocked fetch just fine
   * for non-multipart bodies; only a REAL Blob/File part triggers it. Reported, not silently worked
   * around (per the GMB-10H audit's own §36 rule) — a real browser has no such issue, and Playwright's
   * `gmbOwnerMock.ts` (a real browser context) is unaffected; this is unit-test-only.
   *
   * Until that's fixed (or msw/vitest/jsdom versions move past it), this proves the SAME thing "A" above
   * proves for every other function — the route exists and is wired to the right handler — through
   * `model.respond()` directly: the exact entry point `mswAdapter.ts` itself calls, just without the
   * hanging fetch/FormData layer in between.
   */
  it("POST /gmb/locations/{id}/logo reaches the real handler, not the 'unknown route' path", () => {
    const res = model.respond({
      method: "POST",
      path: "/gmb/locations/loc-1/logo",
      rawBody: "--boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"logo.png\"\r\n\r\nfake-bytes\r\n--boundary--",
      authorization: "Bearer t",
    });
    expect(res.status).toBe(200);
    expect(res.body?.data).toMatchObject({ has_logo: true });
    expect(model.violations.some((v) => v.kind === "unknown_gmb_route")).toBe(false);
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
