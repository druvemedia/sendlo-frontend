import { describe, it, expect } from "vitest";
import {
  CTA_ACTION_TYPES,
  POST_CTA_URL_MAX,
  buildGenerateInput,
  buildPostUpdate,
  ctaRequiresUrl,
  googlePostLine,
  isPublishSupported,
  postEditorSchema,
  postGenerateSchema,
  postGuards,
  postToEditorValues,
  validateCtaUrl,
  type PostEditorValues,
} from "@/lib/gmbPost";
import { makePost } from "@/test/gmb-test-utils";
import type { GmbPostType, GmbPostWorkflowStatus } from "@/types/gmb";

const g = (status: GmbPostWorkflowStatus | null, type: GmbPostType = "UPDATE") =>
  postGuards(makePost({ workflow_status: status, post_type: type }));

describe("postGuards — the §8/§9 Local Post state machine", () => {
  it.each(["GENERATED", "EDITED"] as const)("UPDATE %s → edit + approve; no publish", (s) => {
    expect(g(s)).toMatchObject({ canEdit: true, canApprove: true, canPublish: false });
  });
  it("UPDATE APPROVED → edit + publish; no re-approve", () => {
    expect(g("APPROVED")).toMatchObject({ canEdit: true, canPublish: true, canApprove: false, publishLabel: "Publish to Google" });
  });
  it("UPDATE PUBLISHED → edit only", () => {
    expect(g("PUBLISHED")).toMatchObject({ canEdit: true, canPublish: false, canApprove: false });
  });
  it("UPDATE PUBLISH_FAILED → edit + Retry Publish", () => {
    expect(g("PUBLISH_FAILED")).toMatchObject({ canEdit: true, canPublish: true, publishLabel: "Retry Publish", canApprove: false });
  });
  it("UPDATE PUBLISH_UNKNOWN → edit ONLY: no publish, no retry, no approve", () => {
    expect(g("PUBLISH_UNKNOWN")).toMatchObject({ canEdit: true, canPublish: false, canApprove: false });
  });

  it.each(["OFFER", "EVENT"] as const)("%s can NEVER publish in any state, but can still be edited/approved where the state allows", (type) => {
    for (const s of ["GENERATED", "EDITED", "APPROVED", "PUBLISHED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN"] as const) {
      expect(g(s, type).canPublish).toBe(false);
      expect(g(s, type).canEdit).toBe(true);
    }
    expect(g("GENERATED", type).canApprove).toBe(true);
    expect(g("EDITED", type).canApprove).toBe(true);
  });

  it("null or unrecognised statuses, and a missing post, permit nothing", () => {
    for (const s of [null, "SOMETHING_NEW" as never, "constructor" as never]) {
      expect(g(s)).toMatchObject({ canEdit: false, canApprove: false, canPublish: false });
    }
    expect(postGuards(null)).toMatchObject({ canEdit: false, canApprove: false, canPublish: false });
  });

  it("only UPDATE is publishable", () => {
    expect(isPublishSupported({ post_type: "UPDATE" })).toBe(true);
    expect(isPublishSupported({ post_type: "OFFER" })).toBe(false);
    expect(isPublishSupported({ post_type: "EVENT" })).toBe(false);
  });
});

const vals = (over: Partial<PostEditorValues> = {}): PostEditorValues => ({
  title: "Title",
  body: "A body that is long enough.",
  cta_text: "Order now",
  cta_action_type: "NONE",
  cta_url: "",
  ...over,
});

describe("structured CTA rules (§10)", () => {
  it("offers exactly six action types and no GET_OFFER", () => {
    expect([...CTA_ACTION_TYPES]).toEqual(["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"]);
    expect(CTA_ACTION_TYPES as readonly string[]).not.toContain("GET_OFFER");
  });

  it.each(["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP"] as const)("%s requires a link", (t) => {
    expect(ctaRequiresUrl(t)).toBe(true);
    expect(validateCtaUrl({ cta_action_type: t, cta_url: "" })).toMatch(/enter the link/i);
    expect(validateCtaUrl({ cta_action_type: t, cta_url: "   " })).toMatch(/enter the link/i);
    expect(validateCtaUrl({ cta_action_type: t, cta_url: "https://example.com/x" })).toBeNull();
    expect(validateCtaUrl({ cta_action_type: t, cta_url: "http://example.com/x" })).toBeNull();
  });

  it("CALL and NONE need no link, and a stale one is not an error (it is cleared, never sent)", () => {
    for (const t of ["CALL", "NONE"] as const) {
      expect(ctaRequiresUrl(t)).toBe(false);
      expect(validateCtaUrl({ cta_action_type: t, cta_url: "" })).toBeNull();
      expect(validateCtaUrl({ cta_action_type: t, cta_url: "https://stale.example" })).toBeNull();
    }
  });

  it.each(["ftp://example.com", "javascript:alert(1)", "example.com/book", "//example.com", "https://", "HTTPS://example.com"])(
    "rejects a link that isn't http(s)://…: %s",
    (url) => {
      expect(validateCtaUrl({ cta_action_type: "BOOK", cta_url: url })).toMatch(/http:\/\/ or https:\/\//);
    },
  );

  it("rejects a link with control characters or whitespace inside", () => {
    expect(validateCtaUrl({ cta_action_type: "BOOK", cta_url: "https://a.example/\u0007x" })).not.toBeNull();
    expect(validateCtaUrl({ cta_action_type: "BOOK", cta_url: "https://a.example/a b" })).not.toBeNull();
  });

  it(`accepts a ${POST_CTA_URL_MAX}-character link and rejects ${POST_CTA_URL_MAX + 1}`, () => {
    const at = "https://a.example/" + "x".repeat(POST_CTA_URL_MAX - "https://a.example/".length);
    expect(at).toHaveLength(POST_CTA_URL_MAX);
    expect(validateCtaUrl({ cta_action_type: "BOOK", cta_url: at })).toBeNull();
    expect(validateCtaUrl({ cta_action_type: "BOOK", cta_url: at + "x" })).toMatch(/at most 2048/);
  });
});

describe("postToEditorValues — where the editor starts from", () => {
  it("uses the ORIGINAL generated values when the post was never edited", () => {
    expect(postToEditorValues(makePost())).toEqual({
      title: "Original title",
      body: "Original body text for the post.",
      cta_text: "Order now",
      cta_action_type: "NONE",
      cta_url: "",
    });
  });

  it("prefers edited_* over the originals", () => {
    const v = postToEditorValues(
      makePost({ edited_title: "Edited title", edited_body: "Edited body text here.", edited_cta_text: "Book today", edited_cta_action_type: "BOOK", edited_cta_url: "https://x.example/book" }),
    );
    expect(v).toEqual({ title: "Edited title", body: "Edited body text here.", cta_text: "Book today", cta_action_type: "BOOK", cta_url: "https://x.example/book" });
  });

  it("NEVER uses approved_* (a frozen snapshot), even when edited_* is empty", () => {
    const v = postToEditorValues(
      makePost({ approved_title: "APPROVED T", approved_body: "APPROVED BODY", approved_cta_text: "APPROVED CTA", approved_cta_action_type: "SHOP", approved_cta_url: "https://approved.example" }),
    );
    expect(JSON.stringify(v)).not.toContain("APPROVED");
    expect(JSON.stringify(v)).not.toContain("approved.example");
    expect(v.cta_action_type).toBe("NONE");
  });

  it("a legacy post with no structured CTA starts on 'No button' with no link", () => {
    const v = postToEditorValues(makePost({ edited_cta_action_type: null, edited_cta_url: null, approved_cta_action_type: null }));
    expect(v.cta_action_type).toBe("NONE");
    expect(v.cta_url).toBe("");
  });

  it("nulls become empty strings, never 'null' or undefined", () => {
    const v = postToEditorValues(makePost({ title: null, body: null, cta_text: null }));
    expect(v).toMatchObject({ title: "", body: "", cta_text: "" });
  });
});

describe("buildPostUpdate — always the COMPLETE payload (§11)", () => {
  it("states all five fields, with null for empty ones", () => {
    const out = buildPostUpdate(vals({ title: "  ", cta_text: "" }));
    expect(Object.keys(out).sort()).toEqual(["body", "cta_action_type", "cta_text", "cta_url", "title"]);
    expect(out).toEqual({ title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null });
    for (const v of Object.values(out)) expect(v).not.toBeUndefined();
  });

  it("the highest-value regression: editing only the body still carries title, cta_text, action type and URL", () => {
    const post = makePost({ title: "Original title", body: "Original body", cta_text: "Order now", edited_cta_action_type: "ORDER", edited_cta_url: "https://example.com/order" });
    const values = { ...postToEditorValues(post), body: "A brand new body, long enough." };
    expect(buildPostUpdate(values)).toEqual({
      title: "Original title",
      body: "A brand new body, long enough.",
      cta_text: "Order now",
      cta_action_type: "ORDER",
      cta_url: "https://example.com/order",
    });
  });

  it("NONE → null/null, even with a stale link in state", () => {
    expect(buildPostUpdate(vals({ cta_action_type: "NONE", cta_url: "https://stale.example" }))).toMatchObject({ cta_action_type: null, cta_url: null });
  });

  it("CALL → 'CALL' with a null link, even with a stale link in state", () => {
    expect(buildPostUpdate(vals({ cta_action_type: "CALL", cta_url: "https://stale.example" }))).toMatchObject({ cta_action_type: "CALL", cta_url: null });
  });

  it.each(["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP"] as const)("%s → type + trimmed link", (t) => {
    expect(buildPostUpdate(vals({ cta_action_type: t, cta_url: "  https://example.com/x  " }))).toMatchObject({ cta_action_type: t, cta_url: "https://example.com/x" });
  });

  it("trims the body and the optional text fields", () => {
    expect(buildPostUpdate(vals({ body: "  Body long enough here.  ", title: " T ", cta_text: " C " }))).toMatchObject({ body: "Body long enough here.", title: "T", cta_text: "C" });
  });
});

describe("postEditorSchema", () => {
  const ok = (over: Partial<PostEditorValues> = {}) => postEditorSchema.safeParse(vals(over));
  const messages = (over: Partial<PostEditorValues>) => {
    const r = ok(over);
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}:${i.message}`);
  };

  it("accepts a valid post", () => expect(ok().success).toBe(true));

  it("body: at least 10 characters (after trimming) and no control characters", () => {
    expect(messages({ body: "too short" }).join()).toMatch(/body:.*at least 10/);
    expect(messages({ body: "   short   " }).join()).toMatch(/at least 10/);
    expect(messages({ body: "Body with a \u0007 bell char" }).join()).toMatch(/control characters/);
  });

  it("body has NO hard-coded upper limit: 1500 is only the server's configurable default, so 1501+ characters are not rejected by the frontend", () => {
    for (const n of [1500, 1501, 5000]) {
      const r = ok({ body: "x".repeat(n) });
      expect(r.success).toBe(true);
    }
    expect(messages({ body: "x".repeat(1501) })).toEqual([]);
    expect(buildPostUpdate(vals({ body: "y".repeat(2000) })).body).toHaveLength(2000); // sent as-is, untruncated
  });

  // The contract rejects control characters and carves out no exception for line breaks or tabs, so all
  // of them (Unicode Cc: U+0000–U+001F, U+007F–U+009F) are rejected — and only they.
  const CONTROL_SAMPLES: Array<[string, string]> = [
    ["NUL", "\u0000"],
    ["bell", "\u0007"],
    ["tab", "\t"],
    ["line feed", "\n"],
    ["carriage return", "\r"],
    ["escape", "\u001b"],
    ["unit separator", "\u001f"],
    ["DEL", "\u007f"],
    ["C1 control (NEL)", "\u0085"],
    ["C1 control (U+009F)", "\u009f"],
  ];

  it.each(CONTROL_SAMPLES)("body containing %s is rejected (with a message, not stripped)", (_n, ch) => {
    expect(messages({ body: `A body long enough${ch}with a control char` }).join()).toMatch(/body:.*control characters/);
  });

  it.each(CONTROL_SAMPLES)("title containing %s is rejected", (_n, ch) => {
    expect(messages({ title: `Title${ch}here` }).join()).toMatch(/title:.*control characters/);
  });

  it.each(CONTROL_SAMPLES)("CTA text containing %s is rejected", (_n, ch) => {
    expect(messages({ cta_text: `Order${ch}now` }).join()).toMatch(/cta_text:.*control characters/);
  });

  it("multi-line body text is therefore rejected too — the message names line breaks and tabs", () => {
    expect(messages({ body: "Line one is here\nLine two is here" }).join()).toMatch(/line breaks and tabs/);
    expect(messages({ body: "Column one\tColumn two here" }).join()).toMatch(/control characters/);
  });

  it("nothing beyond control characters is restricted: accents, emoji, punctuation, spaces and zero-width characters pass", () => {
    const text = "Café ☕ — crème brûlée, 50% off! “Quotes” and 日本語 \u200b\u00a0ok.";
    expect(ok({ body: text }).success).toBe(true);
    expect(ok({ title: text }).success).toBe(true);
    expect(ok({ cta_text: text }).success).toBe(true);
    expect(messages({ body: text, title: text, cta_text: text })).toEqual([]);
  });

  it("validation never rewrites the input: buildPostUpdate only trims the ends and never strips inner characters", () => {
    expect(buildPostUpdate(vals({ body: "  Body with  double  spaces here.  " })).body).toBe("Body with  double  spaces here.");
  });

  it("title: optional, at most 255, no control characters", () => {
    expect(ok({ title: "" }).success).toBe(true);
    expect(ok({ title: "t".repeat(255) }).success).toBe(true);
    expect(messages({ title: "t".repeat(256) }).join()).toMatch(/title:.*255/);
    expect(messages({ title: "Bad\ntitle" }).join()).toMatch(/title:.*control/);
  });

  it("CTA text: optional, at most 255, no control characters", () => {
    expect(ok({ cta_text: "" }).success).toBe(true);
    expect(messages({ cta_text: "c".repeat(256) }).join()).toMatch(/cta_text:.*255/);
    expect(messages({ cta_text: "Bad\u0000" }).join()).toMatch(/cta_text:.*control/);
  });

  it("the CTA rules are enforced on cta_url", () => {
    expect(messages({ cta_action_type: "BOOK", cta_url: "" }).join()).toMatch(/cta_url:/);
    expect(messages({ cta_action_type: "ORDER", cta_url: "ftp://x" }).join()).toMatch(/cta_url:.*http/);
    expect(ok({ cta_action_type: "CALL", cta_url: "" }).success).toBe(true);
    expect(ok({ cta_action_type: "NONE", cta_url: "" }).success).toBe(true);
    expect(ok({ cta_action_type: "SHOP", cta_url: "https://a.example/shop" }).success).toBe(true);
  });

  it("rejects an unknown action type (incl. GET_OFFER)", () => {
    expect(postEditorSchema.safeParse(vals({ cta_action_type: "GET_OFFER" as never })).success).toBe(false);
  });
});

describe("post generation", () => {
  const gen = (over: Record<string, string> = {}) =>
    postGenerateSchema.safeParse({ post_type: "UPDATE", topic: "", details: "", cta_text: "", offer_details: "", event_details: "", ...over });

  it("UPDATE needs nothing else", () => expect(gen().success).toBe(true));

  it("OFFER requires non-empty offer_details (after trimming)", () => {
    expect(gen({ post_type: "OFFER" }).success).toBe(false);
    expect(gen({ post_type: "OFFER", offer_details: "   " }).success).toBe(false);
    expect(gen({ post_type: "OFFER", offer_details: "20% off" }).success).toBe(true);
  });

  it("EVENT requires non-empty event_details (after trimming)", () => {
    expect(gen({ post_type: "EVENT" }).success).toBe(false);
    expect(gen({ post_type: "EVENT", event_details: "\n " }).success).toBe(false);
    expect(gen({ post_type: "EVENT", event_details: "Latte art night" }).success).toBe(true);
  });

  it("an OFFER does not need event_details, nor an EVENT offer_details", () => {
    expect(gen({ post_type: "OFFER", offer_details: "x" }).success).toBe(true);
    expect(gen({ post_type: "EVENT", event_details: "x" }).success).toBe(true);
  });

  it("buildGenerateInput sends only what was filled in, and only the chosen type's details", () => {
    const base = { post_type: "UPDATE" as const, topic: "", details: "", cta_text: "", offer_details: "leftover", event_details: "leftover" };
    expect(buildGenerateInput(base)).toEqual({ post_type: "UPDATE" });
    expect(buildGenerateInput({ ...base, topic: " Autumn ", cta_text: "Try it" })).toEqual({ post_type: "UPDATE", topic: "Autumn", cta_text: "Try it" });
    expect(buildGenerateInput({ ...base, post_type: "OFFER", offer_details: " 20% off " })).toEqual({ post_type: "OFFER", offer_details: "20% off" });
    expect(buildGenerateInput({ ...base, post_type: "EVENT", event_details: "Night" })).toEqual({ post_type: "EVENT", event_details: "Night" });
  });
});

describe("googlePostLine — Google's side, kept apart from Sendlo's workflow state", () => {
  it("describes only what is known", () => {
    expect(googlePostLine(makePost({ workflow_status: "PUBLISHED" }))).toMatch(/published on google/i);
    expect(googlePostLine(makePost({ workflow_status: "PUBLISH_UNKNOWN" }))).toMatch(/not confirmed/i);
    expect(googlePostLine(makePost({ workflow_status: "EDITED", published_at: "2026-09-01T00:00:00+00:00" }))).toMatch(/earlier version/i);
    expect(googlePostLine(makePost({ workflow_status: "GENERATED" }))).toBeNull();
  });
});
