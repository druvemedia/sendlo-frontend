import { describe, expect, it } from "vitest";
import { assertFixture, loadFixtureFile, runFixture } from "./fixtureRunner";
import { I3_POST_APPROVE_STATE_COMMIT, I3_REPLY_APPROVE_STATE_COMMIT } from "../../../e2e/gmbBackendModel";
import i3FixturesFile from "../../../e2e/fixtures/gmb-backend-i3-approve-state.json";

/**
 * Golden fixtures for the I3 approve-state-enforcement contract — backend commits
 * b540f1190d13f3ca9482f9c4c994ea9cbdba7310 ("gmb - enforce post approve state", GMB-I3-PHASE-1) and
 * cbf75bb8ba7a915578df326416f5d78f745c18e9 ("gmb - enforce reply approve state", GMB-I3-PHASE-2). A
 * SEPARATE file from `goldenFixtures.test.ts` (pinned to `cb7f729`) and `syncFixtures.test.ts` (pinned
 * to the review-sync commit) — this one is approve-specific and pinned to these two later commits. Same
 * interpreter (`fixtureRunner.ts`), same code-derived-not-live-captured discipline.
 */

const i3Fixtures = loadFixtureFile(i3FixturesFile);

describe("I3 approve-state golden fixtures — provenance", () => {
  it("are pinned to both I3 approve-state commits and labelled as code-derived, not a live capture", () => {
    expect(i3Fixtures.source).toContain("b540f1190d13f3ca9482f9c4c994ea9cbdba7310");
    expect(i3Fixtures.source).toContain("cbf75bb8ba7a915578df326416f5d78f745c18e9");
    expect(I3_POST_APPROVE_STATE_COMMIT).toBe("b540f1190d13f3ca9482f9c4c994ea9cbdba7310");
    expect(I3_REPLY_APPROVE_STATE_COMMIT).toBe("cbf75bb8ba7a915578df326416f5d78f745c18e9");
    expect(i3Fixtures.provenance).toMatch(/CODE-DERIVED/);
    expect(i3Fixtures.provenance).not.toMatch(/live[- ]captured/i);
  });

  it("covers every required case (STEP 5's list, posts and replies)", () => {
    const ids = i3Fixtures.fixtures.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "post-approve-from-generated-succeeds",
        "post-approve-from-edited-succeeds",
        "post-approve-from-approved-is-409",
        "post-approve-from-published-is-409",
        "post-approve-from-publish-failed-is-409",
        "post-approve-from-publish-unknown-is-409",
        "post-publish-unknown-approve-then-publish-still-409",
        "reply-approve-from-generated-succeeds",
        "reply-approve-from-edited-succeeds",
        "reply-approve-from-approved-is-409",
        "reply-approve-from-published-is-409",
        "reply-approve-from-publish-failed-is-409",
        "reply-approve-from-conflict-is-409",
      ]),
    );
    expect(i3Fixtures.fixtures).toHaveLength(13);
  });

  it("every fixture names the exact source file(s) it was derived from", () => {
    for (const f of i3Fixtures.fixtures) {
      expect(f.derivedFrom.length, f.id).toBeGreaterThan(0);
      for (const path of f.derivedFrom) expect(path, f.id).toMatch(/^gmb-service\//);
    }
  });

  it("never invents a PUBLISH_UNKNOWN case for a reply", () => {
    const replyIds = i3Fixtures.fixtures.filter((f) => f.id.startsWith("reply-")).map((f) => f.id);
    expect(replyIds.some((id) => id.includes("publish-unknown") || id.includes("PUBLISH_UNKNOWN"))).toBe(false);
  });
});

describe.each(i3Fixtures.fixtures)("I3 approve-state fixture: $id ($kind)", (f) => {
  it("the model answers exactly as documented", () => {
    const { model, response } = runFixture(f);
    assertFixture(f, model, response);
  });
});

describe("I3 approve-state fixtures — every 409 leaves state completely untouched", () => {
  const rejected409PostIds = [
    "post-approve-from-approved-is-409",
    "post-approve-from-published-is-409",
    "post-approve-from-publish-failed-is-409",
    "post-approve-from-publish-unknown-is-409",
  ];
  const rejected409ReplyIds = [
    "reply-approve-from-approved-is-409",
    "reply-approve-from-published-is-409",
    "reply-approve-from-publish-failed-is-409",
    "reply-approve-from-conflict-is-409",
  ];

  it.each(rejected409PostIds)("%s: workflow_status is exactly what was seeded, nothing else moved", (id) => {
    const f = i3Fixtures.fixtures.find((x) => x.id === id)!;
    const seededStatus = f.seed?.posts?.[0]?.workflow_status;
    const { model } = runFixture(f);
    const post = model.posts.find((p) => p.id === "post-1")!;
    expect(post.workflow_status, id).toBe(seededStatus);
  });

  it.each(rejected409ReplyIds)("%s: workflow_status is exactly what was seeded, nothing else moved", (id) => {
    const f = i3Fixtures.fixtures.find((x) => x.id === id)!;
    const seededStatus = f.seed?.replies?.[0]?.workflow_status;
    const { model } = runFixture(f);
    const reply = model.replies["rev-1"];
    expect(reply.workflow_status, id).toBe(seededStatus);
  });
});
