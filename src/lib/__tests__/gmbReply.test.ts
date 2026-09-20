import { describe, it, expect } from "vitest";
import {
  GmbActionBlockedError,
  googleReplyStateLabel,
  replyErrorMessage,
  replyGuards,
} from "@/lib/gmbReply";
import { ApiError } from "@/services/error";
import { makeReply } from "@/test/gmb-test-utils";
import type { GmbReplyWorkflowStatus } from "@/types/gmb";

const g = (s: GmbReplyWorkflowStatus | null) => replyGuards(makeReply({ workflow_status: s }));

describe("replyGuards — the §7 reply state machine", () => {
  it("no draft yet → only Generate", () => {
    expect(replyGuards(null)).toMatchObject({ canGenerate: true, canRegenerate: false, canEdit: false, canApprove: false, canPublish: false });
  });

  it.each(["GENERATED", "EDITED"] as const)("%s → edit, approve, regenerate; publish unavailable", (s) => {
    expect(g(s)).toMatchObject({ canGenerate: false, canEdit: true, canApprove: true, canRegenerate: true, canPublish: false });
  });

  it("APPROVED → publish + edit; no regenerate, no re-approve", () => {
    expect(g("APPROVED")).toMatchObject({ canPublish: true, canEdit: true, canRegenerate: false, canApprove: false, publishLabel: "Publish to Google" });
  });

  it("PUBLISHED → edit only: no publish, no regenerate, no approve", () => {
    expect(g("PUBLISHED")).toMatchObject({ canEdit: true, canPublish: false, canRegenerate: false, canApprove: false });
  });

  it("PUBLISH_FAILED → Retry Publish + edit; no regenerate", () => {
    expect(g("PUBLISH_FAILED")).toMatchObject({ canPublish: true, publishLabel: "Retry Publish", canEdit: true, canRegenerate: false, canApprove: false });
  });

  it("CONFLICT → edit ONLY: no publish, no retry, no regenerate, no approve", () => {
    expect(g("CONFLICT")).toMatchObject({ canEdit: true, canPublish: false, canRegenerate: false, canApprove: false, canGenerate: false });
  });

  it("regenerate is blocked in every state from APPROVED onward", () => {
    for (const s of ["APPROVED", "PUBLISHED", "PUBLISH_FAILED", "CONFLICT"] as const) expect(g(s).canRegenerate).toBe(false);
  });

  it("a null or unrecognised status permits nothing (never guesses)", () => {
    for (const s of [null, "SOMETHING_NEW" as never, "constructor" as never]) {
      expect(g(s)).toMatchObject({ canGenerate: false, canRegenerate: false, canEdit: false, canApprove: false, canPublish: false });
    }
  });
});

describe("replyErrorMessage", () => {
  it("the generation-attempt cap is a distinct 429 message", () => {
    const capErr = new ApiError(429, "You have reached the maximum number of generation attempts for this review", [{ code: "RATE_LIMITED", message: "x" }], null);
    expect(replyErrorMessage(capErr)).toMatch(/maximum number of AI attempts/i);
  });

  it("a per-minute 429 uses the generic wait message", () => {
    const rate = new ApiError(429, "Too many requests. Limit is 20 per 60s.", [{ code: "RATE_LIMITED", message: "x" }], null);
    expect(replyErrorMessage(rate)).toMatch(/wait a moment/i);
  });

  it("other errors defer to the shared mapper", () => {
    expect(replyErrorMessage(new ApiError(404, "nf", [], null))).toMatch(/couldn't find/i);
    expect(replyErrorMessage(new ApiError(409, "This reply must be approved before it can be published", [], null))).toBe(
      "This reply must be approved before it can be published",
    );
  });
});

describe("GmbActionBlockedError", () => {
  it("is an ApiError(409) carrying its message, so it renders as a normal blocked notice", () => {
    const e = new GmbActionBlockedError("nope");
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(409);
    expect(replyErrorMessage(e)).toBe("nope");
  });
});

describe("googleReplyStateLabel — open enum", () => {
  it("labels known values, shows unknown ones raw, and never resolves inherited keys", () => {
    expect(googleReplyStateLabel("PENDING")).toBe("Pending review by Google");
    expect(googleReplyStateLabel("SOME_NEW_STATE")).toBe("SOME_NEW_STATE");
    expect(googleReplyStateLabel("constructor")).toBe("constructor");
    expect(googleReplyStateLabel(null)).toBeNull();
  });
});
