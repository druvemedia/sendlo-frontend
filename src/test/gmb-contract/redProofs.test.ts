import { describe, expect, it } from "vitest";
import {
  GmbBackendModel,
  SCHEMAS,
  hasBackendControlChars,
  hasFrontendControlChars,
  validateBody,
} from "../../../e2e/gmbBackendModel";
import { assertFixture, fixtures, runFixture } from "./fixtureRunner";

/**
 * STEP 15: proves the reconciliation actually changed observable behaviour, and that the drift guards would have
 * caught each of the OLD (pre-H2) mock mistakes if they were reintroduced. Nothing here is left broken afterwards —
 * every "old" reproduction lives entirely inside its own test, never in `gmbBackendModel.ts`/`gmbOwnerMock.ts`.
 */

describe("1. reverting H1's B-1 fix breaks against the reconciled mock", () => {
  it("the mock's disconnect answer is now the real bodyless shape (data: null) — the OLD frontend handler crashes on it", () => {
    const model = new GmbBackendModel();
    const res = model.respond({ method: "POST", path: "/gmb/accounts/acc-1/disconnect", authorization: "Bearer t" });

    expect(res.body?.data).toBeNull(); // this IS the change GMB-HARDEN-BE-1 / H1 B-1 were about

    // The EXACT shape of the pre-H1 `onSuccess` handler (src/hooks/gmb/useGmbAccounts.ts, before H1):
    //   onSuccess: (updated, accountId) => prev.map(a => a.id === updated.id ? updated : a)
    const oldStyleHandler = (updated: unknown) => {
      const accounts = [{ id: "acc-1", connected: true }];
      return accounts.map((a) => (a.id === (updated as { id: string }).id ? updated : a));
    };
    expect(() => oldStyleHandler(res.body?.data)).toThrow(/Cannot read propert/);
  });

  it("the golden fixture for disconnect is exactly this shape, so any regression back to a body-carrying response fails the fixture suite", () => {
    const f = fixtures.find((x) => x.id === "disconnect-success-data-null")!;
    const { model, response } = runFixture(f);
    expect(() => assertFixture(f, model, response)).not.toThrow();
  });
});

describe("2. GMB-I1-PHASE-3: the model must set PENDING atomically with the queue, for an eligible location", () => {
  /**
   * UPDATED for GMB-I1-PHASE-3 (backend commit 025804834038, "gmb - harden review sync pending"): section 2's
   * ORIGINAL claim — "queueing leaves review_sync_status untouched, this is cb7f729's real behaviour" — was
   * accurate for cb7f729 and is exactly the I-1 bug H2 reconciled the mock TO (not away from). GMB-I1-PHASE-2
   * changed the REAL backend to set PENDING atomically at queue time, for an eligible location; `queueSync`
   * above was updated to match. The tests below assert the NEW, current, correct contract — the reverse of
   * what this section asserted before.
   */
  it("the CORRECT model sets review_sync_status=PENDING atomically with next_review_sync_at, for an eligible location", () => {
    const model = new GmbBackendModel();
    const loc = model.locations.find((l) => l.id === "loc-1")!;
    loc.enabled = true;
    loc.review_sync_status = "OK";
    const res = model.respond({ method: "POST", path: "/gmb/locations/loc-1/sync", authorization: "Bearer t" });
    expect(res.status).toBe(200);
    expect(loc.review_sync_status).toBe("PENDING");
    expect(loc.next_review_sync_at).toBe(model.clock);
  });

  it("STEP 11 proof #1: a queueSync that does NOT set PENDING (the pre-Phase-3 shape) fails the frontend's own 'still syncing' check", () => {
    // The exact PRE-Phase-3 line this model's queueSync had: only `loc.next_review_sync_at = this.clock`.
    const loc: { review_sync_status: string; next_review_sync_at: string | null } = { review_sync_status: "OK", next_review_sync_at: null };
    const oldStyleQueueSync = (l: typeof loc) => {
      l.next_review_sync_at = "2026-09-20T09:00:00+00:00";
      // (deliberately NOT setting review_sync_status — this is the bug)
    };
    oldStyleQueueSync(loc);
    // The frontend's own completion rule (`useGmbReviews.ts`): `awaiting && status !== "PENDING"` means DONE.
    // Under the old buggy shape, status is still "OK" right after queueing — the exact premature-completion bug.
    const frontendWouldConsiderThisDoneAlready = loc.review_sync_status !== "PENDING";
    expect(frontendWouldConsiderThisDoneAlready).toBe(true); // this IS the bug, reproduced
  });

  it("the ineligible-location gate never sets PENDING and never mutates the location", () => {
    const model = new GmbBackendModel();
    const loc = model.locations.find((l) => l.id === "loc-1")!;
    loc.enabled = false; // ineligible
    loc.review_sync_status = "OK";
    const before = loc.next_review_sync_at;
    const res = model.respond({ method: "POST", path: "/gmb/locations/loc-1/sync", authorization: "Bearer t" });
    expect(res.status).toBe(409);
    expect(loc.review_sync_status).toBe("OK");
    expect(loc.next_review_sync_at).toBe(before);
  });
});

describe("3. a disconnect mock returning a body is caught by the golden-fixture assertion", () => {
  it("assertFixture rejects a response whose data is an account object instead of null", () => {
    const f = fixtures.find((x) => x.id === "disconnect-success-data-null")!;
    const model = new GmbBackendModel();
    const buggyResponse = {
      status: 200,
      body: { success: true, message: "Google account disconnected", data: { id: "acc-1", connected: false }, errors: [], metadata: null },
    };
    expect(() => assertFixture(f, model, buggyResponse)).toThrow(/response mismatch/);
  });
});

describe("4. a schema that treats context extra keys as 'ignore' instead of 'forbid' is caught", () => {
  it("the REAL context schema rejects an unknown key", () => {
    const { errors } = validateBody(SCHEMAS.context, JSON.stringify({ nickname: "x" }), true);
    expect(errors).toEqual([{ field: "body.nickname", message: "Extra inputs are not permitted", type: "extra_forbidden" }]);
  });

  it("a MUTATED schema with extra:'ignore' would silently accept the same body — proving the drift guard has teeth", () => {
    const mutated = { ...SCHEMAS.context, extra: "ignore" as const };
    const { errors } = validateBody(mutated, JSON.stringify({ nickname: "x" }), true);
    expect(errors).toEqual([]); // the bug: nothing catches the unknown key
  });
});

describe("5. applying the frontend's stricter post validation inside the mock is caught", () => {
  it("a post body containing LF/CRLF/tab is accepted by the REAL backend rule", () => {
    const f = fixtures.find((x) => x.id === "post-put-multiline-body-accepted")!;
    const body = (f.request.body as { body: string }).body;
    expect(hasBackendControlChars(body)).toBe(false);
    const { model, response } = runFixture(f);
    expect(() => assertFixture(f, model, response)).not.toThrow();
  });

  it("the SAME body would be WRONGLY rejected if the mock used the frontend's own (stricter) control-character rule instead", () => {
    const f = fixtures.find((x) => x.id === "post-put-multiline-body-accepted")!;
    const body = (f.request.body as { body: string }).body;
    // This is exactly the mistake STEP 7 warns against: "do not apply stricter frontend validation inside the
    // backend mock." Using `hasFrontendControlChars` (the frontend's own CONTROL regex) here would reject a body
    // the real backend accepts — the two functions genuinely disagree on this exact input, which is the point.
    expect(hasFrontendControlChars(body)).toBe(true);
    expect(hasFrontendControlChars(body)).not.toBe(hasBackendControlChars(body));
  });
});
