import { describe, it, expect } from "vitest";
import {
  TOPIC_UNRELATED_MESSAGE,
  gmbBlockReason,
  gmbErrorMessage,
  gmbRequestId,
  isGmbNotFound,
  mapGmbServiceValidationMessage,
} from "@/lib/gmbErrors";
import { ApiError } from "@/services/error";

function e(status: number, opts: { code?: string; message?: string; field?: string; requestId?: string } = {}) {
  const errors = opts.code || opts.field ? [{ code: opts.code, field: opts.field, message: opts.message ?? "x" }] : [];
  return new ApiError(status, opts.message ?? "err", errors, opts.requestId ?? null);
}

describe("gmbErrorMessage — contract §16 UX taxonomy", () => {
  it("404 → not-found copy, no permission-denied branch (contract §3: ownership mismatches are 404)", () => {
    expect(gmbErrorMessage(e(404, { code: "NOT_FOUND" }))).toMatch(/couldn't find/i);
    expect(isGmbNotFound(e(404))).toBe(true);
    expect(isGmbNotFound(e(409))).toBe(false);
  });

  it("409 → surfaces the backend's own message (state-machine violations carry their own copy)", () => {
    expect(gmbErrorMessage(e(409, { message: "This reply must be approved before it can be published" }))).toBe(
      "This reply must be approved before it can be published",
    );
  });

  it("409 with no message falls back to generic conflict copy", () => {
    expect(gmbErrorMessage(new ApiError(409, "", [], null))).toMatch(/conflicts with the current state/i);
  });

  it("422 → surfaces the first field message (FastAPI-level shape)", () => {
    expect(gmbErrorMessage(e(422, { field: "body.cta_url", message: "cta_url must start with http(s)://" }))).toBe(
      "cta_url must start with http(s)://",
    );
  });

  it("429 → fixed wait copy, never references a Retry-After delay", () => {
    const msg = gmbErrorMessage(e(429, { code: "RATE_LIMITED" }));
    expect(msg).toMatch(/wait a moment/i);
    expect(msg).not.toMatch(/retry-after/i);
  });

  it("502/503/504 → temporarily unavailable; 500 → generic server problem", () => {
    expect(gmbErrorMessage(e(502, { code: "EXTERNAL_SERVICE_ERROR" }))).toMatch(/temporarily unavailable/i);
    expect(gmbErrorMessage(e(500))).toMatch(/server had a problem/i);
  });

  it("status 0 → offline", () => {
    expect(gmbErrorMessage(e(0))).toMatch(/offline/i);
  });

  it("non-ApiError → generic connection message", () => {
    expect(gmbErrorMessage(new Error("boom"))).toMatch(/connection/i);
  });

  it("exposes the request id when present", () => {
    expect(gmbRequestId(e(500, { requestId: "req-9" }))).toBe("req-9");
    expect(gmbRequestId("nope")).toBeNull();
  });
});

/**
 * GMB-HARDEN-2B: service-level `ValidationException` messages (`{code:"VALIDATION_ERROR", message}`,
 * no `field`) are internal prose — every reason token the backend actually emits (gmb-service source at
 * cb7f729/746f7ad, every `raise ValidationException(...)` call site, none omitted — see
 * `mapGmbServiceValidationMessage`'s own header comment for the exact file/function list) must map to
 * plain owner-facing copy, and an unrecognized message must NEVER leak its raw text.
 */
describe("mapGmbServiceValidationMessage — every known GMB service-level validation reason", () => {
  it.each([
    // Reply text — `Invalid reply text (...)` / `services/ai/reply_validation.py::_validate_basic_shape`, min 5.
    ["Invalid reply text (empty)", "Write a reply before saving."],
    ["Invalid reply text (too_short)", "Write at least 5 characters."],
    ["Invalid reply text (too_long)", "Reply is too long."],
    ["Invalid reply text (control_chars)", "Reply contains unsupported control characters."],
    // Reply approve, defense-in-depth — `Cannot approve an invalid reply (...)`, same reason set.
    ["Cannot approve an invalid reply (too_short)", "Write at least 5 characters."],
    ["Cannot approve an invalid reply (control_chars)", "Reply contains unsupported control characters."],
    // Post body — `Invalid post body (...)` / `services/ai/post_validation.py::_validate_basic_shape`, min 10.
    ["Invalid post body (empty)", "Write some post text before saving."],
    ["Invalid post body (too_short)", "Write at least 10 characters."],
    ["Invalid post body (too_long)", "Post text is too long."],
    ["Invalid post body (control_chars)", "Post text contains unsupported control characters."],
    // Post approve, defense-in-depth — `Cannot approve an invalid post (...)`, same reason set as post body.
    ["Cannot approve an invalid post (too_short)", "Write at least 10 characters."],
    // Post title — `Invalid post title (...)` / `validate_edited_optional_field` (no empty/too_short: optional).
    ["Invalid post title (too_long)", "Title is too long."],
    ["Invalid post title (control_chars)", "Title contains unsupported control characters."],
    // CTA text — `Invalid CTA text (...)` / `validate_edited_optional_field`.
    ["Invalid CTA text (too_long)", "Button text is too long."],
    ["Invalid CTA text (control_chars)", "Button text contains unsupported control characters."],
    // Structured CTA — `Invalid structured CTA (...)` / `validate_structured_cta`, all 7 reasons.
    ["Invalid structured CTA (url_without_action_type)", "Choose a button type before adding a link."],
    ["Invalid structured CTA (invalid_action_type)", "That button type isn't supported."],
    ["Invalid structured CTA (url_required_for_action_type)", "Enter the link this button should open."],
    ["Invalid structured CTA (url_must_be_absent_for_call)", "A Call button can't have a link — remove it and try again."],
    ["Invalid structured CTA (invalid_url_scheme)", "The link must start with http:// or https://."],
    ["Invalid structured CTA (url_too_long)", "The link is too long."],
    ["Invalid structured CTA (control_chars)", "The link can't contain control characters."],
    // Structured CTA approve, defense-in-depth — `Cannot approve an invalid structured CTA (...)`.
    ["Cannot approve an invalid structured CTA (url_required_for_action_type)", "Enter the link this button should open."],
    ["Cannot approve an invalid structured CTA (control_chars)", "The link can't contain control characters."],
    // Automation — `services/automation_settings_service.py::update`, standalone messages, no "(reason)" suffix.
    ["auto_reply_min_rating/auto_reply_max_rating must be between 1 and 5", "Ratings must be between 1 and 5."],
    ["auto_reply_min_rating must be <= auto_reply_max_rating", "The minimum rating can't be higher than the maximum rating."],
    // Post generate — `services/gmb_post_generation_service.py::generate`, standalone messages.
    ["offer_details is required when post_type is OFFER", "Describe the offer so the AI has something to work with."],
    ["event_details is required when post_type is EVENT", "Describe the event so the AI has something to work with."],
  ] as const)("%s → %s", (raw, expected) => {
    expect(mapGmbServiceValidationMessage(raw)).toBe(expected);
  });

  it("a completely unknown message is never shown raw — falls back to the generic copy", () => {
    expect(mapGmbServiceValidationMessage("Something the backend never documented happened")).toBe(
      "Some details weren't accepted. Please review and try again.",
    );
  });

  it("a known prefix with an UNKNOWN reason token still never exposes that token", () => {
    const result = mapGmbServiceValidationMessage("Invalid reply text (some_new_reason_not_yet_mapped)");
    expect(result).not.toContain("some_new_reason_not_yet_mapped");
    expect(result).toBe("Some details weren't accepted. Please review and try again.");
  });

  it("never returns a string containing a bare snake_case reason token for any of the known-prefix cases", () => {
    // Belt-and-suspenders: even if a future edit to the tables forgets a case, this catches a raw token leaking.
    const KNOWN_TOKENS = [
      "empty", "too_short", "too_long", "control_chars", "url_without_action_type", "invalid_action_type",
      "url_required_for_action_type", "url_must_be_absent_for_call", "invalid_url_scheme", "url_too_long",
    ];
    for (const prefix of ["Invalid reply text", "Invalid post body", "Invalid post title", "Invalid CTA text", "Invalid structured CTA"]) {
      for (const token of KNOWN_TOKENS) {
        const result = mapGmbServiceValidationMessage(`${prefix} (${token})`);
        expect(result, `${prefix} (${token})`).not.toBe(`${prefix} (${token})`);
        expect(result, `${prefix} (${token})`).not.toContain(token);
      }
    }
  });
});

describe("gmbErrorMessage — service-level 422s go through the reason mapper; FastAPI-level ones don't", () => {
  it("a service-level reply-edit 422 (contract's own real backend message) shows owner-facing copy, not the raw reason", () => {
    const err = e(422, { code: "VALIDATION_ERROR", message: "Invalid reply text (too_short)" });
    const result = gmbErrorMessage(err);
    expect(result).toBe("Write at least 5 characters.");
    expect(result).not.toContain("too_short");
  });

  it("a service-level post-CTA 422 shows owner-facing copy", () => {
    const err = e(422, { code: "VALIDATION_ERROR", message: "Invalid structured CTA (url_required_for_action_type)" });
    expect(gmbErrorMessage(err)).toBe("Enter the link this button should open.");
  });

  it("a service-level automation 422 shows owner-facing copy, not the snake_case field names", () => {
    const err = e(422, { code: "VALIDATION_ERROR", message: "auto_reply_min_rating must be <= auto_reply_max_rating" });
    const result = gmbErrorMessage(err);
    expect(result).toBe("The minimum rating can't be higher than the maximum rating.");
    expect(result).not.toContain("auto_reply_min_rating");
  });

  it("a FastAPI-level 422 (has `field`) is UNCHANGED — including a BE-1 Business Context length violation, whose own Pydantic message is already plain English", () => {
    const err = e(422, { field: "body.business_name", message: "String should have at most 255 characters" });
    expect(gmbErrorMessage(err)).toBe("String should have at most 255 characters");
  });

  it("a FastAPI-level 422 with a snake_case field name in its message is still passed through as-is (it is not a service-level reason token)", () => {
    const err = e(422, { field: "body.auto_reply_min_rating", message: "Input should be a whole number between 1 and 5" });
    expect(gmbErrorMessage(err)).toBe("Input should be a whole number between 1 and 5");
  });

  it("a 422 with no error entries at all falls back to the same generic copy as an unrecognized service message", () => {
    expect(gmbErrorMessage(new ApiError(422, "err", [], null))).toBe(
      "Some details weren't accepted. Please review and try again.",
    );
  });
});

describe("non-validation statuses are completely unaffected by the GMB-HARDEN-2B change", () => {
  it("401/404/409/429/502/500 keep their exact pre-existing presentation", () => {
    expect(gmbErrorMessage(new ApiError(401, "expired", [{ code: "UNAUTHORIZED", message: "expired" }], null))).toBe(
      getUnauthorizedFallback(),
    );
    expect(gmbErrorMessage(e(404, { code: "NOT_FOUND" }))).toMatch(/couldn't find/i);
    expect(gmbErrorMessage(e(409, { message: "This post must be approved before it can be published" }))).toBe(
      "This post must be approved before it can be published",
    );
    expect(gmbErrorMessage(e(429, { code: "RATE_LIMITED" }))).toMatch(/wait a moment/i);
    expect(gmbErrorMessage(e(502, { code: "EXTERNAL_SERVICE_ERROR" }))).toMatch(/temporarily unavailable/i);
    expect(gmbErrorMessage(e(500))).toMatch(/server had a problem/i);
  });
});

/** 401 falls through to the shared `getDisplayMessage` default branch — this file does not special-case
 * it (see `gmbErrorMessage`'s own `default:` case), so this just documents that the 422 change didn't
 * accidentally touch it, without asserting the shared helper's own exact copy. */
function getUnauthorizedFallback(): string {
  const err = new ApiError(401, "expired", [{ code: "UNAUTHORIZED", message: "expired" }], null);
  return gmbErrorMessage(err);
}

describe("red-on-old-code proof (GMB-HARDEN-2B)", () => {
  /** The exact OLD line this phase replaced: `error.errors[0]?.message ?? "..."` — no reason mapping at all. */
  function oldGmbErrorMessage(error: unknown): string {
    if (!(error instanceof ApiError)) return "Something went wrong. Please check your connection and try again.";
    if (error.status !== 422) return gmbErrorMessage(error); // only the 422 branch differs
    return error.errors[0]?.message ?? "Some details weren't accepted. Please review and try again.";
  }

  it("the OLD implementation exposed the raw internal reason token", () => {
    const err = e(422, { code: "VALIDATION_ERROR", message: "Invalid reply text (too_short)" });
    expect(oldGmbErrorMessage(err)).toBe("Invalid reply text (too_short)");
    expect(oldGmbErrorMessage(err)).toContain("too_short");
  });

  it("the NEW implementation shows only owner-facing copy for the identical error", () => {
    const err = e(422, { code: "VALIDATION_ERROR", message: "Invalid reply text (too_short)" });
    expect(gmbErrorMessage(err)).toBe("Write at least 5 characters.");
    expect(gmbErrorMessage(err)).not.toContain("too_short");
  });
});

describe("GMB-12G-4: structured block reasons (errors[].block_reason)", () => {
  const backendMsg =
    "This topic doesn't appear to be related to your business, so no post was generated. Choose a topic your customers would expect from your business, or add the service in Sendlo first";
  const unrelated = new ApiError(422, backendMsg, [
    { code: "VALIDATION_ERROR", message: backendMsg, block_reason: "TOPIC_UNRELATED" },
  ], "req-1");

  it("reads the block reason from the real top-level `errors[]` envelope shape", () => {
    expect(gmbBlockReason(unrelated)).toBe("TOPIC_UNRELATED");
  });

  it("TOPIC_UNRELATED gets the dedicated copy, never the raw code or the backend prose", () => {
    const text = gmbErrorMessage(unrelated);
    expect(text).toBe(TOPIC_UNRELATED_MESSAGE);
    expect(text).not.toContain("TOPIC_UNRELATED");
    expect(text).toMatch(/services, customers, seasonal advice, or business expertise/);
  });

  it("is structured-only: the same text WITHOUT a block_reason is not treated as a topic error", () => {
    const plain = new ApiError(422, backendMsg, [{ code: "VALIDATION_ERROR", message: backendMsg }], null);
    expect(gmbBlockReason(plain)).toBeNull();
    expect(gmbErrorMessage(plain)).not.toBe(TOPIC_UNRELATED_MESSAGE);
  });

  it("an unknown or other block reason (e.g. NO_TOPIC_AVAILABLE) keeps the existing message handling", () => {
    const msg = "topic is required when topic_mode is MANUAL";
    const other = new ApiError(422, msg, [{ code: "VALIDATION_ERROR", message: msg, block_reason: "NO_TOPIC_AVAILABLE" }], null);
    expect(gmbErrorMessage(other)).toBe("Enter a topic, or switch to automatic topics.");
  });

  it.each([400, 401, 404, 409, 429, 502])("a %s is never read as a block reason", (status) => {
    const e = new ApiError(status, "x", [{ code: "X", message: "x", block_reason: "TOPIC_UNRELATED" }], null);
    expect(gmbBlockReason(e)).toBeNull();
    expect(gmbErrorMessage(e)).not.toBe(TOPIC_UNRELATED_MESSAGE);
  });

  it("non-ApiError values have no block reason", () => {
    expect(gmbBlockReason(new Error("boom"))).toBeNull();
    expect(gmbBlockReason(null)).toBeNull();
  });
});
