import { describe, expect, it } from "vitest";
import { assertFixture, loadFixtureFile, runFixture } from "./fixtureRunner";
import { POST_SCHEDULING_SERIES_COMMIT } from "../../../e2e/gmbBackendModel";
import postSchedulingSeriesFixturesFile from "../../../e2e/fixtures/gmb-backend-post-scheduling-series.json";

/**
 * GMB-10H-1: golden fixtures for the GMB-10F (one-time scheduling), GMB-10G (recurring post series) and
 * GMB-10D.2 (owner logo) additive contract — backend commit af091703c532cdc25869536d86a103efe36e4c32
 * ("gmb services - 10G + FIX-1"). A SEPARATE file from `goldenFixtures.test.ts` (pinned to `cb7f729`) and
 * `i3ApproveStateFixtures.test.ts` (pinned to the I3 approve-state commits) — same interpreter
 * (`fixtureRunner.ts`), same code-derived-not-live-captured discipline. Not exhaustive: this proves the
 * MODEL answers each documented case correctly, matching this phase's own scope (data layer, no UI) —
 * it is not a substitute for the full contract-test coverage a later UI phase's tests will add.
 */

const fixtures = loadFixtureFile(postSchedulingSeriesFixturesFile);

describe("post-scheduling/series/logo golden fixtures — provenance", () => {
  it("are pinned to the 10G+FIX-1 commit and labelled as code-derived, not a live capture", () => {
    expect(fixtures.source).toContain("af091703c532cdc25869536d86a103efe36e4c32");
    expect(POST_SCHEDULING_SERIES_COMMIT).toBe("af091703c532cdc25869536d86a103efe36e4c32");
    expect(fixtures.provenance).toMatch(/CODE-DERIVED/);
    expect(fixtures.provenance).not.toMatch(/live[- ]captured/i);
  });

  it("covers schedule/series/occurrence/logo success and conflict cases", () => {
    const ids = fixtures.fixtures.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "schedule-create-success",
        "schedule-create-not-approved-is-409",
        "schedule-create-already-scheduled-is-409",
        "schedule-reschedule-success",
        "schedule-reschedule-stale-version-is-409",
        "schedule-cancel-success",
        "schedule-cancel-publishing-is-409",
        "post-edit-cancels-active-schedule",
        "series-create-success",
        "series-create-manual-topic-required-is-422",
        "series-update-version-conflict-is-409",
        "series-pause-then-resume-roundtrip",
        "series-resume-of-cancelled-is-409",
        "occurrence-skip-success",
        "occurrence-skip-already-published-is-409",
        "logo-upload-sets-has-logo-true",
        "logo-delete-clears-has-logo",
        "logo-response-never-carries-a-key-or-url",
      ]),
    );
  });

  it("every fixture names the exact source file(s) it was derived from", () => {
    for (const f of fixtures.fixtures) {
      expect(f.derivedFrom.length, f.id).toBeGreaterThan(0);
      for (const path of f.derivedFrom) expect(path, f.id).toMatch(/^gmb-service\//);
    }
  });

  it("the logo response never carries a logo_object_key or a logo URL", () => {
    const f = fixtures.fixtures.find((x) => x.id === "logo-response-never-carries-a-key-or-url")!;
    const { response } = runFixture(f);
    const data = response.body!.data as Record<string, unknown>;
    expect(Object.keys(data)).not.toContain("logo_object_key");
    expect(Object.keys(data)).not.toContain("logo_url");
    expect(JSON.stringify(data)).not.toMatch(/https?:\/\//);
  });
});

describe.each(fixtures.fixtures)("post-scheduling/series/logo fixture: $id ($kind)", (f) => {
  it("the model answers exactly as documented", () => {
    const { model, response } = runFixture(f);
    assertFixture(f, model, response);
  });
});
