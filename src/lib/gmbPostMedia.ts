import type { GmbGoogleMediaStatus, GmbPost, GmbPostImageStatus } from "@/types/gmb";

/**
 * GMB-10H-2: presentation-only mappings for the GMB-10D (AI thumbnail) / GMB-10E (Google media outcome)
 * additive fields. Two SEPARATE tables, kept apart on purpose (per the phase brief): `image_status` and
 * `google_media_status` are two different backend state machines that happen to both describe "what's
 * going on with this post's photo," but merging them into one map would silently conflate "Sendlo
 * generated a thumbnail" with "Google accepted it at publish time" — two independently-failable steps.
 * Nothing here decides anything; it only labels the backend's own state.
 */

interface StatusCopy {
  label: string;
  description: string;
}

const IMAGE_STATUS_COPY: Record<GmbPostImageStatus, StatusCopy> = {
  SKIPPED: {
    label: "No image",
    description: "No thumbnail was generated for this post (image generation was off, or unavailable).",
  },
  PENDING: {
    label: "Generating image…",
    description: "A thumbnail is being generated for this post.",
  },
  SUCCEEDED: {
    label: "Image ready",
    description: "A thumbnail was generated successfully.",
  },
  FAILED: {
    label: "Image generation failed",
    description: "Thumbnail generation failed. The post's text is unaffected and can still be used.",
  },
  EXPIRED: {
    label: "Image expired",
    description: "The stored thumbnail was removed after its retention period. It can be regenerated.",
  },
};

/** `null` means "no image was ever considered for this post" (a pre-GMB-10D post, or the feature is
 * off) — distinct from `SKIPPED` (a considered decision), but presented with the same neutral label. */
export function imageStatusLabel(status: GmbPostImageStatus | null | undefined): string {
  if (!status) return "No image";
  return IMAGE_STATUS_COPY[status]?.label ?? status;
}
export function imageStatusDescription(status: GmbPostImageStatus | null | undefined): string {
  if (!status) return "No thumbnail has ever been generated for this post.";
  return IMAGE_STATUS_COPY[status]?.description ?? "";
}

const GOOGLE_MEDIA_STATUS_COPY: Record<GmbGoogleMediaStatus, StatusCopy> = {
  ATTACHED: {
    label: "Published with photo",
    description: "Google confirmed the photo was attached to the published post.",
  },
  UNCONFIRMED: {
    label: "Published, photo unconfirmed",
    description: "The post was sent with a photo, but Google's confirmation of the photo wasn't available.",
  },
  TEXT_ONLY_NO_IMAGE: {
    label: "Published without a photo",
    description: "No thumbnail was available when this post was published, so it published as text-only.",
  },
  TEXT_ONLY_OBJECT_MISSING: {
    label: "Published without a photo",
    description: "The stored thumbnail could not be found when this post was published, so it published as text-only.",
  },
  TEXT_ONLY_INELIGIBLE: {
    label: "Published without a photo",
    description: "The generated thumbnail didn't meet Google's photo requirements, so this post published as text-only.",
  },
  TEXT_ONLY_MEDIA_REJECTED: {
    label: "Published without a photo",
    description: "Google didn't accept the photo, so this post published as text-only.",
  },
};

export function googleMediaStatusLabel(status: GmbGoogleMediaStatus | null | undefined): string {
  if (!status) return "Not yet published";
  return GOOGLE_MEDIA_STATUS_COPY[status]?.label ?? status;
}
export function googleMediaStatusDescription(status: GmbGoogleMediaStatus | null | undefined): string {
  if (!status) return "This post's publish media outcome isn't known yet — it hasn't been published.";
  return GOOGLE_MEDIA_STATUS_COPY[status]?.description ?? "";
}

/** True only for the two outcomes that mean Google actually has the photo — every `TEXT_ONLY_*` value is
 * a deliberate, informational outcome, never a "Google rejected the post" claim on its own. */
export function googleMediaAttached(status: GmbGoogleMediaStatus | null | undefined): boolean {
  return status === "ATTACHED" || status === "UNCONFIRMED";
}

/**
 * A single, ordered read of "where is this post's photo right now" — built ONLY from the two backend
 * fields above, never a new business rule (per the phase brief §A.5). `google_media_status` wins once
 * set (a publish outcome is more final than the generation state that preceded it); otherwise the
 * generation-stage `image_status` describes it.
 */
export type PostMediaState =
  | { kind: "published_with_photo" }
  | { kind: "published_without_photo"; reason: GmbGoogleMediaStatus }
  | { kind: "photo_ready" }
  | { kind: "photo_generating" }
  | { kind: "photo_failed" }
  | { kind: "photo_expired" }
  | { kind: "no_photo" };

export function postMediaState(post: Pick<GmbPost, "image_status" | "google_media_status">): PostMediaState {
  if (post.google_media_status) {
    return googleMediaAttached(post.google_media_status)
      ? { kind: "published_with_photo" }
      : { kind: "published_without_photo", reason: post.google_media_status };
  }
  switch (post.image_status) {
    case "SUCCEEDED":
      return { kind: "photo_ready" };
    case "PENDING":
      return { kind: "photo_generating" };
    case "FAILED":
      return { kind: "photo_failed" };
    case "EXPIRED":
      return { kind: "photo_expired" };
    case "SKIPPED":
    case null:
    case undefined:
    default:
      return { kind: "no_photo" };
  }
}

/**
 * Fix B: does publishing this post NOW risk going to Google without its photo? True while the backend still
 * reports the AI thumbnail as `PENDING` (queued or being generated — publishing then sends text only and the
 * photo is never added afterwards), and for any `image_status` this client does not recognise (never assumed
 * ready). Every known settled state — `SUCCEEDED`, `FAILED`, `SKIPPED`, `EXPIRED` — and "no image requested"
 * (`null`) keep the existing publish behaviour. Applies to every post the Publish action can reach.
 */
const KNOWN_IMAGE_STATUSES: readonly string[] = ["SKIPPED", "PENDING", "SUCCEEDED", "FAILED", "EXPIRED"];

export type PhotoPublishRisk = "pending" | "unknown" | null;

export function photoPublishRisk(post: Pick<GmbPost, "image_status"> | null | undefined): PhotoPublishRisk {
  const status = post?.image_status;
  if (status == null) return null;
  if (status === "PENDING") return "pending";
  return KNOWN_IMAGE_STATUSES.includes(status) ? null : "unknown";
}

/** Accessible alt text for the rendered thumbnail — describes what it's a photo OF (this post), never
 * empty (a decorative `alt=""` would be wrong here: the image is the post's own content, not chrome). */
export function postThumbnailAlt(post: Pick<GmbPost, "title" | "edited_title" | "post_type">): string {
  const title = post.edited_title ?? post.title;
  return title ? `Photo for "${title}"` : `Photo for this ${post.post_type.toLowerCase()} post`;
}
