/**
 * GMB-10H-2: IANA timezone data for the reusable timezone selector — foundation for later scheduling
 * (GMB-10H-3) and recurring-series (GMB-10H-4) forms; `time_zone` is otherwise unused this phase.
 *
 * Source of the zone list: `Intl.supportedValuesOf("timeZone")` — a real runtime API (Node 18+, every
 * evergreen browser this app already targets), not a hand-maintained list. This is deliberately NOT the
 * "tiny hardcoded list of common zones" the phase brief warns against: the ~400-zone IANA set below is
 * what's actually shown whenever the runtime supports the API, which is effectively always in this app's
 * target environments. `FALLBACK_TIME_ZONES` only exists so the selector still works (with a short,
 * clearly-labelled list) on a runtime that genuinely lacks it — not as the intended primary source.
 *
 * This file computes NOTHING about scheduling: no offsets, no DST resolution, no "what time is it in
 * zone X right now" — that's the backend's job (`utc_offset`/`dst_adjusted` on `GmbPostSchedule`/
 * `GmbPostSeriesOccurrence`, computed server-side). The one date-ish thing here, `browserTimeZone()`,
 * only reads the browser's OWN reported zone for use as a non-authoritative suggestion — it is never
 * called automatically, and nothing here writes it into any stored value on its own.
 */

const FALLBACK_TIME_ZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Moscow",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
  "Pacific/Auckland",
];

let cached: string[] | null = null;

/** Every IANA timezone identifier the runtime knows about, sorted. `Intl.supportedValuesOf("timeZone")`
 * omits the plain "UTC" identifier on at least this project's Node/ICU version (confirmed: 418 zones
 * back, none of them "UTC") even though it's a real, valid IANA/CLDR name a business may well want to
 * pick — added back explicitly rather than trusting the runtime's list to be complete for this one
 * commonly-needed value. */
export function listIanaTimeZones(): string[] {
  if (cached) return cached;
  if (typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function") {
    try {
      cached = [...new Set([...Intl.supportedValuesOf("timeZone"), "UTC"])].sort();
      return cached;
    } catch {
      /* fall through to the static fallback below */
    }
  }
  cached = FALLBACK_TIME_ZONES;
  return cached;
}

/** "America/Los_Angeles" -> "America/Los Angeles". The only transformation applied — never a city-name
 * lookup table (that would just be a second, harder-to-maintain zone list to keep in sync). */
export function timezoneLabel(zone: string): string {
  return zone.replace(/_/g, " ");
}

/** The browser's own reported current zone, or `null` if it can't be read. A SUGGESTION only — see this
 * file's own header. Never called on mount/automatically by anything in this phase. */
export function browserTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
