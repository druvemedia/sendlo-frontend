import { describe, expect, it } from "vitest";
import { GmbBackendModel } from "../../../e2e/gmbBackendModel";

/**
 * STEP 6 / STEP 12: the FRONTEND CONTRACT VIOLATION RECORDER. Every case here is something the real backend would
 * TOLERATE (the response is still answered exactly as `gmbBackendModel.ts`'s route handlers say it would be — never
 * bent to make the frontend "pass") but that the frontend must never actually send. `respond()` never changes
 * behaviour because of a violation; `violations` only ever grows.
 */

function withLocation(opts: ConstructorParameters<typeof GmbBackendModel>[0] = {}) {
  const model = new GmbBackendModel({ noAccounts: true, ...opts });
  model.accounts.push({ id: "acc-1", google_user_id: "g-1", email: "o@acme.example", connected: true, token_expires_at: null, created_at: "2026-09-01T00:00:00+00:00" });
  model.addLocation({ id: "loc-1", enabled: true });
  return model;
}
const AUTH = { authorization: "Bearer test" };

describe("frontend contract violations — publish/approve must never carry a body", () => {
  it("publish reply WITH a body: backend silently ignores it (real behaviour), but the recorder flags it", () => {
    const model = withLocation();
    model.seedReviews("loc-1", 1);
    model.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply", ...AUTH });
    model.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply/approve", ...AUTH });
    const res = model.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply/publish", rawBody: JSON.stringify({ text: "smuggled" }), ...AUTH });

    expect(res.status).toBe(200); // the backend really does ignore an unexpected body here — not fabricated
    expect((res.body?.data as { reply: { workflow_status: string } }).reply.workflow_status).toBe("PUBLISHED");
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "body_on_bodyless_endpoint", path: "/gmb/reviews/rev-1/reply/publish" }));
  });

  it("approve post WITH a body: same split — backend proceeds, the recorder flags it", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
    const res = model.respond({ method: "POST", path: "/gmb/posts/post-1/approve", rawBody: JSON.stringify({ note: "please approve" }), ...AUTH });

    expect(res.status).toBe(200);
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "body_on_bodyless_endpoint", path: "/gmb/posts/post-1/approve" }));
  });
});

describe("frontend contract violations — post PUT must always be a complete replacement", () => {
  it("an incomplete post PUT: the schema DEFAULTS the missing keys to null (real behaviour — full replacement is NOT backend-enforced), and the recorder flags the omission separately", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1", title: "Old title", cta_text: "Old CTA" });
    const res = model.respond({ method: "PUT", path: "/gmb/posts/post-1", rawBody: JSON.stringify({ body: "Only the body field, nothing else." }), ...AUTH });

    expect(res.status).toBe(200);
    const data = res.body?.data as { edited_title: string | null; edited_cta_text: string | null };
    expect(data.edited_title).toBeNull(); // CLEARED, not "left alone" — this is the real footgun the contract warns about
    expect(data.edited_cta_text).toBeNull();
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "incomplete_post_put", path: "/gmb/posts/post-1" }));
  });

  it("a complete post PUT records no such violation", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
    model.respond({ method: "PUT", path: "/gmb/posts/post-1", rawBody: JSON.stringify({ title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null }), ...AUTH });
    expect(model.violations.filter((v) => v.kind === "incomplete_post_put")).toEqual([]);
  });

  it("an incomplete automation PUT: the backend resets the omitted fields to their DEFAULTS (not an error), and the recorder flags it", () => {
    const model = withLocation();
    const res = model.respond({ method: "PUT", path: "/gmb/locations/loc-1/automation", rawBody: JSON.stringify({}), ...AUTH });
    expect(res.status).toBe(200);
    expect(res.body?.data).toMatchObject({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 });
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "incomplete_automation_put" }));
  });
});

describe("frontend contract violations — CTA rules stricter than the backend's own prefix check", () => {
  it("a CTA url containing whitespace passes the backend's check but violates the frontend's own rule", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
    const res = model.respond({
      method: "PUT",
      path: "/gmb/posts/post-1",
      rawBody: JSON.stringify({ title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: "BOOK", cta_url: "https://x.example/book now" }),
      ...AUTH,
    });
    expect(res.status).toBe(200); // the backend's own check is a prefix check only — it does not reject whitespace
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "invalid_cta_combination" }));
  });

  it("CALL with a cta_url: rejected by the backend AND flagged by the recorder", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
    const res = model.respond({
      method: "PUT",
      path: "/gmb/posts/post-1",
      rawBody: JSON.stringify({ title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: "CALL", cta_url: "https://x.example" }),
      ...AUTH,
    });
    expect(res.status).toBe(422);
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "invalid_cta_combination" }));
  });
});

describe("frontend contract violations — control characters", () => {
  it("a vertical tab (\\u000B): the BACKEND accepts it (its rule is narrower), but the FRONTEND'S OWN rule forbids it — recorded", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
    const res = model.respond({
      method: "PUT",
      path: "/gmb/posts/post-1",
      rawBody: JSON.stringify({ title: null, body: "A body with a vertical tab \u000B in it, long enough.", cta_text: null, cta_action_type: null, cta_url: null }),
      ...AUTH,
    });
    expect(res.status).toBe(200); // hasBackendControlChars("\u000B") is false: 11 is not <9 and not in (13,32)
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "control_characters_sent" }));
  });

  it("a NUL character: rejected by the backend too, and STILL separately recorded (defense in depth)", () => {
    const model = withLocation();
    model.seedPost({ id: "post-1", gmb_location_id: "loc-1" });
    const res = model.respond({
      method: "PUT",
      path: "/gmb/posts/post-1",
      rawBody: JSON.stringify({ title: null, body: "A body with a NUL \u0000 character, long enough.", cta_text: null, cta_action_type: null, cta_url: null }),
      ...AUTH,
    });
    expect(res.status).toBe(422);
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "control_characters_sent" }));
  });
});

describe("frontend contract violations — everything else on STEP 12's list", () => {
  it("unknown keys in a request body", () => {
    const model = withLocation();
    const res = model.respond({ method: "PUT", path: "/gmb/locations/loc-1/context", rawBody: JSON.stringify({ nickname: "Coffee Co" }), ...AUTH });
    expect(res.status).toBe(422);
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "extra_keys_sent" }));
  });

  it("an empty context PUT (nothing changed) is flagged — nothing worth sending", () => {
    const model = withLocation();
    const res = model.respond({ method: "PUT", path: "/gmb/locations/loc-1/context", rawBody: "{}", ...AUTH });
    expect(res.status).toBe(200); // the backend accepts a bare {} as a real, if pointless, no-op PUT
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "empty_context_put" }));
  });

  it("the OAuth callback fetched by the frontend: the backend's real answer (a 302 redirect) is returned, AND flagged", () => {
    const model = withLocation();
    const res = model.respond({ method: "GET", path: "/gmb/oauth/callback", search: "?gmb=connected", ...AUTH });
    expect(res.status).toBe(302); // the real shape — not a fabricated error
    expect(res.body).toBeNull();
    expect(model.callbackHits).toBe(1);
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "oauth_callback_fetched" }));
  });

  it("an unexpected / unhandled GMB route: a real Starlette-shaped 404, AND flagged", () => {
    const model = withLocation();
    const res = model.respond({ method: "GET", path: "/gmb/frobnicate", ...AUTH });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Not Found", data: null, errors: [], metadata: expect.any(Object) });
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "unknown_gmb_route", path: "/gmb/frobnicate" }));
  });

  it("a known path with the wrong HTTP verb: a real 405, AND flagged", () => {
    const model = withLocation();
    const res = model.respond({ method: "DELETE", path: "/gmb/accounts", ...AUTH });
    expect(res.status).toBe(405);
    expect(model.violations).toContainEqual(expect.objectContaining({ kind: "unknown_gmb_route", path: "/gmb/accounts", detail: expect.stringMatching(/not for this HTTP verb/) }));
  });
});

describe("the recorder never changes a response because of a violation (STEP 12's core requirement)", () => {
  it("the SAME publish request, with and without an extra body, gets the SAME response", () => {
    const clean = withLocation();
    clean.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply", ...AUTH });
    clean.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply/approve", ...AUTH });
    const cleanRes = clean.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply/publish", ...AUTH });

    const dirty = withLocation();
    dirty.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply", ...AUTH });
    dirty.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply/approve", ...AUTH });
    const dirtyRes = dirty.respond({ method: "POST", path: "/gmb/reviews/rev-1/reply/publish", rawBody: JSON.stringify({ x: 1 }), ...AUTH });

    expect(dirtyRes).toEqual(cleanRes);
    expect(clean.violations).toEqual([]);
    expect(dirty.violations.length).toBeGreaterThan(0);
  });
});
