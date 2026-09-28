import { describe, expect, it } from "vitest";
import {
  googleMediaAttached,
  googleMediaStatusLabel,
  imageStatusLabel,
  postMediaState,
  postThumbnailAlt,
} from "@/lib/gmbPostMedia";
import type { GmbGoogleMediaStatus, GmbPostImageStatus } from "@/types/gmb";

const ALL_IMAGE_STATUSES: GmbPostImageStatus[] = ["SKIPPED", "PENDING", "SUCCEEDED", "FAILED", "EXPIRED"];
const ALL_GOOGLE_MEDIA_STATUSES: GmbGoogleMediaStatus[] = [
  "ATTACHED",
  "UNCONFIRMED",
  "TEXT_ONLY_NO_IMAGE",
  "TEXT_ONLY_OBJECT_MISSING",
  "TEXT_ONLY_INELIGIBLE",
  "TEXT_ONLY_MEDIA_REJECTED",
];

describe("imageStatusLabel / googleMediaStatusLabel — every exact backend value is handled, no fallthrough", () => {
  it.each(ALL_IMAGE_STATUSES)("%s has a real, non-raw label", (status) => {
    const label = imageStatusLabel(status);
    expect(label).not.toBe(status);
    expect(label.length).toBeGreaterThan(0);
  });

  it("null/undefined never throws and reads as 'no image'", () => {
    expect(imageStatusLabel(null)).toBe("No image");
    expect(imageStatusLabel(undefined)).toBe("No image");
  });

  it.each(ALL_GOOGLE_MEDIA_STATUSES)("%s has a real, non-raw label", (status) => {
    const label = googleMediaStatusLabel(status);
    expect(label).not.toBe(status);
    expect(label.length).toBeGreaterThan(0);
  });

  it("null/undefined never throws and reads as 'not yet published'", () => {
    expect(googleMediaStatusLabel(null)).toMatch(/not yet published/i);
  });
});

describe("googleMediaAttached — distinguishes a real attach from every TEXT_ONLY_* outcome", () => {
  it("ATTACHED and UNCONFIRMED are attached", () => {
    expect(googleMediaAttached("ATTACHED")).toBe(true);
    expect(googleMediaAttached("UNCONFIRMED")).toBe(true);
  });

  it.each(["TEXT_ONLY_NO_IMAGE", "TEXT_ONLY_OBJECT_MISSING", "TEXT_ONLY_INELIGIBLE", "TEXT_ONLY_MEDIA_REJECTED"] as const)(
    "%s is NOT attached (never presented as a Google rejection)",
    (status) => {
      expect(googleMediaAttached(status)).toBe(false);
    },
  );

  it("null is not attached", () => {
    expect(googleMediaAttached(null)).toBe(false);
  });
});

describe("postMediaState — a single ordered read of image_status/google_media_status, never a new rule", () => {
  it("a confirmed Google attach is 'published_with_photo', regardless of the generation-stage image_status", () => {
    expect(postMediaState({ image_status: "SUCCEEDED", google_media_status: "ATTACHED" })).toEqual({ kind: "published_with_photo" });
    expect(postMediaState({ image_status: "SUCCEEDED", google_media_status: "UNCONFIRMED" })).toEqual({ kind: "published_with_photo" });
  });

  it("a TEXT_ONLY_* outcome is 'published_without_photo' carrying the exact reason, never collapsed", () => {
    expect(postMediaState({ image_status: "FAILED", google_media_status: "TEXT_ONLY_MEDIA_REJECTED" })).toEqual({
      kind: "published_without_photo",
      reason: "TEXT_ONLY_MEDIA_REJECTED",
    });
  });

  it("no publish outcome yet: falls back to the generation-stage image_status", () => {
    expect(postMediaState({ image_status: "SUCCEEDED", google_media_status: null })).toEqual({ kind: "photo_ready" });
    expect(postMediaState({ image_status: "PENDING", google_media_status: null })).toEqual({ kind: "photo_generating" });
    expect(postMediaState({ image_status: "FAILED", google_media_status: null })).toEqual({ kind: "photo_failed" });
    expect(postMediaState({ image_status: "EXPIRED", google_media_status: null })).toEqual({ kind: "photo_expired" });
    expect(postMediaState({ image_status: "SKIPPED", google_media_status: null })).toEqual({ kind: "no_photo" });
  });

  it("neither field set at all: 'no_photo', never a crash", () => {
    expect(postMediaState({ image_status: null, google_media_status: null })).toEqual({ kind: "no_photo" });
  });
});

describe("postThumbnailAlt", () => {
  it("uses the edited title over the original when both exist", () => {
    expect(postThumbnailAlt({ title: "Original", edited_title: "Edited", post_type: "UPDATE" })).toBe('Photo for "Edited"');
  });

  it("falls back to the post type when there is no title at all", () => {
    expect(postThumbnailAlt({ title: null, edited_title: null, post_type: "OFFER" })).toBe("Photo for this offer post");
  });

  it("is never empty", () => {
    expect(postThumbnailAlt({ title: null, edited_title: null, post_type: "EVENT" }).length).toBeGreaterThan(0);
  });
});
