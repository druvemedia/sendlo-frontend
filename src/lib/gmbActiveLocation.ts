import { isProfileExpired } from "@/lib/gmbLocation";
import type { GmbLocation } from "@/types/gmb";

/**
 * Active-location rules for the `/gmb` workspace, kept pure so the hook, the switcher and the tests apply
 * them identically. Identity is ALWAYS `location.id` — never an array index, a display name or an address.
 */

/** Where the active location came from — only a valid `?location=` is ever written back to storage. */
export type ActiveLocationSource = "url" | "remembered" | "default";

const STORAGE_PREFIX = "sendlo_gmb_active_location_";

/** One key per Google account, so account A's choice can never apply to account B. */
export function activeLocationStorageKey(accountId: string): string {
  return `${STORAGE_PREFIX}${accountId}`;
}

/** Storage can be missing, blocked or throw (private windows, SSR) — every access is guarded. */
function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The stored id for this account, if any. UNTRUSTED: callers must check it against the fetched list. */
export function readRememberedLocationId(accountId: string): string | null {
  try {
    const value = storage()?.getItem(activeLocationStorageKey(accountId));
    return value ? value : null;
  } catch {
    return null;
  }
}

/** Stores the location id and nothing else — no location object, review/post id or text. */
export function rememberLocationId(accountId: string, locationId: string): void {
  try {
    storage()?.setItem(activeLocationStorageKey(accountId), locationId);
  } catch {
    /* storage full or blocked — the URL still carries the choice */
  }
}

export function forgetLocationId(accountId: string): void {
  try {
    storage()?.removeItem(activeLocationStorageKey(accountId));
  } catch {
    /* ignore */
  }
}

/** A location Sendlo can act on: enabled and not past Google's Content retention. */
export function isUsableLocation(location: Pick<GmbLocation, "enabled" | "profile_sync_status">): boolean {
  return location.enabled && !isProfileExpired(location);
}

/** The first usable location, otherwise simply the first one in the list. `undefined` for an empty list. */
export function defaultLocation(locations: GmbLocation[]): GmbLocation | undefined {
  return locations.find(isUsableLocation) ?? locations[0];
}

/** Keeps the first occurrence of every id, so rows can safely be keyed by `location.id`. */
export function uniqueLocations(locations: GmbLocation[]): GmbLocation[] {
  const seen = new Set<string>();
  return locations.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
}

/**
 * URL id → remembered id → default. Both ids are only HINTS: each must match the `id` of a location in the
 * account's own fetched list, otherwise it is ignored and the next rule applies.
 */
export function pickActiveLocation(
  locations: GmbLocation[],
  hints: { urlId?: string | null; rememberedId?: string | null },
): { location: GmbLocation; source: ActiveLocationSource } | null {
  const byId = (id: string | null | undefined) => (id ? locations.find((l) => l.id === id) : undefined);
  const fromUrl = byId(hints.urlId);
  if (fromUrl) return { location: fromUrl, source: "url" };
  const fromMemory = byId(hints.rememberedId);
  if (fromMemory) return { location: fromMemory, source: "remembered" };
  const fallback = defaultLocation(locations);
  return fallback ? { location: fallback, source: "default" } : null;
}

/** Short state note for the switcher; `null` for a normal, usable location. */
export function locationStatusNote(location: Pick<GmbLocation, "enabled" | "profile_sync_status">): string | null {
  if (isProfileExpired(location)) return "Profile expired";
  if (!location.enabled) return "Not enabled";
  return null;
}

/** Client-side filter over what the list already carries — never a new discovery call. Every
 * whitespace-separated term must appear in the name, address or category. */
export function filterLocations(locations: GmbLocation[], query: string): GmbLocation[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return locations;
  return locations.filter((l) => {
    const haystack = [l.display_name, l.address, l.primary_category_name].filter(Boolean).join(" ").toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}
