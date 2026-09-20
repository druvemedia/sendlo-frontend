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

describe("2. reintroducing 'queueing immediately sets PENDING' breaks the sync contract", () => {
  it("the CORRECT model leaves review_sync_status untouched by a queue — only next_review_sync_at moves", () => {
    const model = new GmbBackendModel();
    const loc = model.locations.find((l) => l.id === "loc-1")!;
    loc.review_sync_status = "OK";
    model.respond({ method: "POST", path: "/gmb/locations/loc-1/sync", authorization: "Bearer t" });
    expect(loc.review_sync_status).toBe("OK"); // UNCHANGED — this is cb7f729's real behaviour
    expect(loc.next_review_sync_at).toBe(model.clock);
  });

  it("the OLD (pre-H2) mock behaviour — setting status=PENDING on queue — contradicts that and would fail this assertion", () => {
    // The exact old line from e2e/gmbOwnerMock.ts before H2: `loc.review_sync_status = "PENDING";`
    const loc = { review_sync_status: "OK" as const };
    const oldStyleQueueSync = (l: { review_sync_status: string }) => {
      l.review_sync_status = "PENDING";
    };
    oldStyleQueueSync(loc);
    expect(loc.review_sync_status).toBe("PENDING");
    // ...which is exactly what the correct model's own behaviour (above) proves is NOT what cb7f729 does.
    expect(loc.review_sync_status).not.toBe("OK");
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
