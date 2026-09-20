import { describe, expect, it } from "vitest";
import { assertFixture, FIXTURE_PROVENANCE, FIXTURE_SOURCE, fixtures, runFixture } from "./fixtureRunner";
import { BACKEND_COMMIT } from "../../../e2e/gmbBackendModel";

/**
 * Golden fixtures for backend commit cb7f72993b5d29f6b0a0aa16c6d330b67dd8e9f2 (STEP 13). Every fixture is
 * CODE-DERIVED — read from the gmb-service/shared-lib source at that commit, not captured live (see
 * `e2e/fixtures/gmb-backend-cb7f729.json`'s own `_provenance`/`derivedFrom` fields; STEP 13's explicit requirement:
 * never claim a live capture that didn't happen). This file proves the `GmbBackendModel` answers each one exactly —
 * so a drift in the model shows up here, independent of any E2E test or of `gmbOwnerMock.ts`'s Playwright glue.
 */

describe("golden fixtures — provenance", () => {
  it("are pinned to backend commit cb7f729 and labelled as code-derived, not a live capture", () => {
    expect(FIXTURE_SOURCE).toContain("cb7f72993b5d29f6b0a0aa16c6d330b67dd8e9f2");
    expect(BACKEND_COMMIT).toBe("cb7f72993b5d29f6b0a0aa16c6d330b67dd8e9f2");
    expect(FIXTURE_PROVENANCE).toMatch(/CODE-DERIVED/);
    expect(FIXTURE_PROVENANCE).not.toMatch(/live[- ]captured/i);
  });

  it("cover every required representative case (STEP 13)", () => {
    const kinds = fixtures.map((f) => f.kind);
    expect(kinds.some((k) => k.startsWith("success") && !k.includes("data:null"))).toBe(true);
    expect(kinds.some((k) => k.includes("data:null"))).toBe(true);
    expect(kinds).toContain("404");
    expect(kinds).toContain("409");
    expect(kinds).toContain("422 FastAPI");
    expect(kinds).toContain("422 service-level");
    expect(kinds).toContain("429");
    // Business Context specifically (STEP 13's stated minimum).
    expect(fixtures.some((f) => f.id === "context-put-language-null-resets-to-en")).toBe(true);
    expect(fixtures.some((f) => f.id === "context-put-overlong-text-422-fastapi")).toBe(true);
  });

  it("every fixture names the exact source file(s) it was derived from", () => {
    for (const f of fixtures) {
      expect(f.derivedFrom.length, f.id).toBeGreaterThan(0);
      for (const path of f.derivedFrom) expect(path, f.id).toMatch(/^(gmb-service|shared-lib)\//);
    }
  });
});

describe.each(fixtures)("fixture: $id ($kind)", (f) => {
  it("the model answers exactly as documented", () => {
    const { model, response } = runFixture(f);
    assertFixture(f, model, response);
  });

  if (f.noRetryAfterHeader) {
    it("carries no Retry-After header (the backend never sends one)", () => {
      const { response } = runFixture(f);
      expect(response.headers?.["Retry-After"]).toBeUndefined();
      expect(response.headers?.["retry-after"]).toBeUndefined();
    });
  }
});
