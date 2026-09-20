import type { GmbLocation } from "@/types/gmb";

/**
 * Display/gating rules for a `GmbLocation`, kept as pure functions so every component (and the later
 * reviews/posts checkpoints) applies them identically. Contract §6 and §15.
 */

/** Google's own growing enum (contract §6) — a label lookup for values we know, never a closed
 * `switch`. Anything unrecognised is shown as the raw string Google sent. */
const BUSINESS_STATUS_LABELS: Record<string, string> = {
  OPEN: "Open",
  CLOSED_PERMANENTLY: "Permanently closed",
  CLOSED_TEMPORARILY: "Temporarily closed",
};

export function businessStatusLabel(status: string | null | undefined): string | null {
  if (!status) return null;
  return Object.prototype.hasOwnProperty.call(BUSINESS_STATUS_LABELS, status) ? BUSINESS_STATUS_LABELS[status] : status;
}

/** `is_verified` is tri-state; `null` ("not yet determined") is unverified for every gating and
 * display decision — never verified, never a separate "pending" state. */
export function isLocationVerified(location: Pick<GmbLocation, "is_verified">): boolean {
  return location.is_verified === true;
}

/** Google Content retention expired: every Google-derived field is null, `enabled` may still be true. */
export function isProfileExpired(location: Pick<GmbLocation, "profile_sync_status">): boolean {
  return location.profile_sync_status === "EXPIRED";
}

/** The name to show for a location. Never blank: a null `display_name` (expired, or not yet synced)
 * gets an explicit placeholder rather than an empty card. */
export function locationTitle(location: Pick<GmbLocation, "display_name" | "profile_sync_status">): string {
  if (location.display_name) return location.display_name;
  return isProfileExpired(location) ? "Location profile expired" : "Unnamed location";
}

/** Whether Sendlo can treat this location as ready to act on Google's behalf. Used for display now;
 * later checkpoints reuse it to gate review-reply/post actions. */
export function canActOnLocation(location: GmbLocation): boolean {
  return location.enabled && isLocationVerified(location) && !isProfileExpired(location);
}

const SYNC_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  OK: "Up to date",
  PARTIAL: "Partially synced",
  FAILED: "Failed",
  EXPIRED: "Expired",
};

/** Sync statuses are closed unions in the contract, but an unrecognised value still shows as-is. */
export function syncStatusLabel(status: string): string {
  return Object.prototype.hasOwnProperty.call(SYNC_STATUS_LABELS, status) ? SYNC_STATUS_LABELS[status] : status;
}
