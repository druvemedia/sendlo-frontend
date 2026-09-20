import { describe, expect, it } from "vitest";
import { assertFixture, loadFixtureFile, runFixture } from "./fixtureRunner";
import { SYNC_CONTRACT_COMMIT } from "../../../e2e/gmbBackendModel";
import syncFixturesFile from "../../../e2e/fixtures/gmb-backend-025804834038.json";

/**
 * Golden fixtures for the review-sync contract as of backend commit
 * 025804834038a858c702a1fe58d37e616e276d02 ("gmb - harden review sync pending", GMB-I1-PHASE-2). A SEPARATE
 * file from `goldenFixtures.test.ts` (STEP 5): that one stays pinned to `cb7f729` and is left untouched —
 * these are review-sync-specific and pinned to the LATER commit that changed exactly this behavior. Same
 * interpreter (`fixtureRunner.ts`), same code-derived-not-live-captured discipline.
 */

const syncFixtures = loadFixtureFile(syncFixturesFile);

describe("sync golden fixtures — provenance", () => {
  it("are pinned to backend commit 025804834038 and labelled as code-derived, not a live capture", () => {
    expect(syncFixtures.source).toContain("025804834038a858c702a1fe58d37e616e276d02");
    expect(SYNC_CONTRACT_COMMIT).toBe("025804834038a858c702a1fe58d37e616e276d02");
    expect(syncFixtures.provenance).toMatch(/CODE-DERIVED/);
    expect(syncFixtures.provenance).not.toMatch(/live[- ]captured/i);
  });

  it("cover every required case (STEP 5's list of 8)", () => {
    const ids = syncFixtures.fixtures.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "sync-eligible-queue-sets-pending",
        "sync-ineligible-disabled-409",
        "sync-ineligible-disconnected-account-409",
        "sync-ineligible-missing-google-resource-409",
        "sync-pending-location-read",
        "sync-terminal-ok-read",
        "sync-terminal-partial-read",
        "sync-terminal-failed-read",
      ]),
    );
    expect(syncFixtures.fixtures).toHaveLength(8);
  });

  it("every fixture names the exact source file(s) it was derived from", () => {
    for (const f of syncFixtures.fixtures) {
      expect(f.derivedFrom.length, f.id).toBeGreaterThan(0);
      for (const path of f.derivedFrom) expect(path, f.id).toMatch(/^gmb-service\//);
    }
  });
});

describe.each(syncFixtures.fixtures)("sync fixture: $id ($kind)", (f) => {
  it("the model answers exactly as documented", () => {
    const { model, response } = runFixture(f);
    assertFixture(f, model, response);
  });
});

describe("sync fixtures — the eligibility gate never mutates an ineligible location", () => {
  it("all three 409 fixtures leave review_sync_status exactly as arranged", () => {
    for (const id of ["sync-ineligible-disabled-409", "sync-ineligible-disconnected-account-409", "sync-ineligible-missing-google-resource-409"]) {
      const f = syncFixtures.fixtures.find((x) => x.id === id)!;
      const { model } = runFixture(f);
      const loc = model.locations.find((l) => l.id === "loc-1")!;
      expect(loc.review_sync_status, id).toBe("OK"); // never became PENDING
    }
  });
});
