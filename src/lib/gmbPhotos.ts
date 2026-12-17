import { ApiError } from "@/services/error";
import { gmbErrorMessage, gmbLiveActionReason } from "@/lib/gmbErrors";
import type { GmbLocationPhoto, GmbPhotoCategory } from "@/types/gmb";

/* GMB-PHOTOS-1: copy and client-side pre-checks for business photos. The backend validates every file again (it
 * decodes and re-encodes each one) and is the authority: these checks only stop a request that would certainly be
 * refused, using the backend's default limits (docs/GMB_FRONTEND_INTEGRATION.md §27.25). A deployment that raises
 * a limit still works — the server's own per-file answer is always shown. */

/** `GMB_LOCATION_PHOTO_MAX_FILES_PER_BATCH` default. */
export const PHOTO_MAX_FILES = 10;
/** `GMB_LOCATION_PHOTO_UPLOAD_MAX_BYTES` default: raw bytes accepted per file. */
export const PHOTO_MAX_FILE_BYTES = 15 * 1024 * 1024;
/** Nginx caps one request body at 20 MB; leave room for the multipart envelope. */
export const PHOTO_MAX_REQUEST_BYTES = 19 * 1024 * 1024;
export const PHOTO_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_ACCEPT_ATTR = PHOTO_ACCEPTED_TYPES.join(",");

export const PHOTO_CATEGORY_LABELS: Record<GmbPhotoCategory, string> = {
  ADDITIONAL: "General",
  EXTERIOR: "Exterior",
  INTERIOR: "Interior",
  PRODUCT: "Products",
  AT_WORK: "At work",
  FOOD_AND_DRINK: "Food and drink",
  MENU: "Menu",
  COMMON_AREA: "Common areas",
  ROOMS: "Rooms",
  TEAMS: "Team",
};

export function photoCategoryLabel(category: string): string {
  return PHOTO_CATEGORY_LABELS[category as GmbPhotoCategory] ?? category;
}

export interface PhotoFileIssue {
  name: string;
  message: string;
}

/** Files that would certainly be refused, with why. Everything else is sent and judged by the server. */
export function photoFileIssues(files: File[]): PhotoFileIssue[] {
  const out: PhotoFileIssue[] = [];
  for (const f of files) {
    if (f.size === 0) out.push({ name: f.name, message: "The file is empty." });
    else if (!(PHOTO_ACCEPTED_TYPES as readonly string[]).includes(f.type)) {
      out.push({ name: f.name, message: "Unsupported format — use JPEG, PNG or WEBP." });
    } else if (f.size > PHOTO_MAX_FILE_BYTES) {
      out.push({ name: f.name, message: `Larger than ${formatBytes(PHOTO_MAX_FILE_BYTES)}.` });
    }
  }
  return out;
}

/** A selection-level problem (too many files, too large together), or null when the selection can be sent. */
export function photoSelectionProblem(files: File[]): string | null {
  if (files.length === 0) return null;
  if (files.length > PHOTO_MAX_FILES) return `Choose up to ${PHOTO_MAX_FILES} photos at a time.`;
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total > PHOTO_MAX_REQUEST_BYTES) {
    return `These photos add up to ${formatBytes(total)}. Upload at most ${formatBytes(PHOTO_MAX_REQUEST_BYTES)} at a time — split them into smaller groups.`;
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** Where a photo is, in words that never claim it is on Google before Google created it. */
export function photoStatusLabel(photo: Pick<GmbLocationPhoto, "status" | "removal_source">): string {
  switch (photo.status) {
    case "QUEUED":
      return "Saved in Sendlo — waiting to send to Google";
    case "UPLOADING":
      return "Sending to Google…";
    case "PUBLISHED":
      return "On Google";
    case "FAILED":
      return "Not added to Google";
    case "UNKNOWN":
      return "Google may have this photo";
    case "REMOVED":
      return photo.removal_source === "SYNC" ? "No longer on Google" : "Removed from Google";
    default:
      return photo.status;
  }
}

export type PhotoTone = "pending" | "success" | "warning" | "error" | "muted";

export function photoStatusTone(status: string): PhotoTone {
  if (status === "QUEUED" || status === "UPLOADING") return "pending";
  if (status === "PUBLISHED") return "success";
  if (status === "UNKNOWN") return "warning";
  if (status === "FAILED") return "error";
  return "muted";
}

export function isPhotoInFlight(status: string): boolean {
  return status === "QUEUED" || status === "UPLOADING";
}

/** Failure reasons that mean Sendlo's copy (or the right to use it) is gone for good: retrying can't help, a fresh
 * upload can — the backend no longer counts a FAILED or REMOVED photo as a duplicate. */
const REUPLOAD_REASONS = new Set(["LOCAL_COPY_MISSING", "LOCAL_COPY_UNUSABLE", "OWNERSHIP_CHANGED"]);

/**
 * What the owner can do about a photo's last failure, from the backend's own fields (`can_retry` decides; the
 * reason only picks the wording). Shown next to the backend's `failure_message`. Null when there is nothing to add.
 */
export function photoFailureGuidance(
  photo: Pick<GmbLocationPhoto, "status" | "failure_reason" | "can_retry">,
): string | null {
  if (photo.status === "QUEUED" && photo.failure_reason) {
    // Requeued with a backoff after a temporary problem (e.g. storage or Google briefly unavailable).
    return "The last attempt hit a temporary problem. Sendlo will try again automatically.";
  }
  if (photo.status !== "FAILED") return null;
  if (photo.can_retry) {
    return photo.failure_reason === "STORAGE_UNAVAILABLE"
      ? "This was a temporary storage problem, not a problem with your photo. Retry in a few minutes."
      : null;
  }
  if (photo.failure_reason && REUPLOAD_REASONS.has(photo.failure_reason)) {
    return "This upload can't be retried. Upload the photo again to add it.";
  }
  if (photo.failure_reason === "GOOGLE_REJECTED") return null; // Google's refusal is final for this photo.
  return "This upload can't be retried. Upload the photo again to try once more.";
}

/** The stable reason of a photo request error (`errors[].reason`, else the code). */
export function photoErrorReason(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  return gmbLiveActionReason(error) ?? error.code ?? null;
}

const REASON_MESSAGES: Record<string, string> = {
  FEATURE_DISABLED: "Adding photos to Google from Sendlo isn't switched on yet.",
  LOCATION_NOT_READY: "Enable this location and let it sync with Google before adding photos.",
  ACCOUNT_DISCONNECTED: "Your Google account is disconnected. Reconnect it, then try again.",
  GOOGLE_AUTH_FAILED: "Google rejected Sendlo's access to your account. Reconnect Google, then try again.",
  IDEMPOTENCY_KEY_MISMATCH: "This upload changed while it was being sent. Choose the photos again and upload.",
  NOT_RETRYABLE: "This photo can't be retried. Upload it again instead.",
  DUPLICATE_RISK_NOT_ACCEPTED: "Google may already have this photo. Check your profile, then confirm to retry anyway.",
  LOCAL_COPY_MISSING: "Sendlo no longer has this photo. Upload it again.",
  LOCAL_COPY_UNUSABLE: "Sendlo's copy of this photo can't be used. Upload it again.",
  STORAGE_UNAVAILABLE: "Sendlo couldn't read its copy of this photo just now. Try again in a few minutes.",
  OWNERSHIP_CHANGED: "This photo was added by a previous owner of this Google account, so it can't be retried. Upload it again.",
  DUPLICATE:
    "This photo has been uploaded again for this location since it failed, so this copy can't be retried. Check the newer copy in the list.",
  PHOTO_UPLOADING: "This photo is being sent to Google right now. Try again in a moment.",
  PHOTO_ON_GOOGLE: "This photo is (or may be) on Google. Remove it from Google first, or remove it from Sendlo only.",
  CONFIRMATION_REQUIRED: "Confirm that the photo should be removed from Google.",
  NOT_ON_GOOGLE: "This photo isn't on Google.",
  GOOGLE_REFERENCE_EXPIRED:
    "Sendlo no longer holds this photo's Google link (it's kept for 30 days). Remove it in Google Business Profile.",
  LOCATION_MISMATCH: "This photo doesn't belong to this location on Google.",
  LIST_INCOMPLETE: "This location has too many photos on Google to check completely. Nothing was changed.",
  GOOGLE_PERMISSION_DENIED: "Google didn't allow this for your profile.",
  GOOGLE_RATE_LIMITED: "Google is limiting requests right now. Try again in a few minutes.",
  GOOGLE_UNAVAILABLE: "Google couldn't be reached. Nothing was changed — try again shortly.",
  LOCATION_UNAVAILABLE: "This location isn't available on Google right now. Try again later.",
  ACCOUNT_RESTRICTED: "This account is being deleted, so changes can't be made.",
  TEMPORARILY_UNAVAILABLE: "Sendlo couldn't confirm your account's status. Nothing was done — try again shortly.",
};

export function photoErrorMessage(error: unknown): string {
  const reason = photoErrorReason(error);
  if (reason && Object.prototype.hasOwnProperty.call(REASON_MESSAGES, reason)) return REASON_MESSAGES[reason];
  if (error instanceof ApiError && error.status === 0) {
    return "The request didn't reach Sendlo or its answer was lost. Check the list below before trying again.";
  }
  if (error instanceof ApiError && error.status === 429) return "Too many requests — wait a little, then try again.";
  if (error instanceof ApiError && error.status === 404) return "This photo or location isn't available any more.";
  return gmbErrorMessage(error);
}

/** True when the backend says uploads are switched off on this deployment. */
export function isPhotosDisabled(error: unknown): boolean {
  return photoErrorReason(error) === "FEATURE_DISABLED";
}

export function isPhotoAuthFailure(error: unknown): boolean {
  return photoErrorReason(error) === "GOOGLE_AUTH_FAILED";
}
