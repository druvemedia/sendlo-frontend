import type { GmbBusinessContext, GmbBusinessContextInput } from "@/types/gmb";

/**
 * Form <-> API mapping for the business context, which is the ONE partial-merge PUT (contract §5):
 * an omitted key leaves the server value alone, an explicit `null` clears it.
 *
 * The form therefore sends only what the user actually changed, measured against the last server
 * state ("baseline"):
 *   - unchanged field  -> key omitted   (server keeps whatever it has, even if newer than our copy)
 *   - field emptied    -> `null`        (explicit clear)
 *   - field edited     -> the new value
 * No fetch-merge-resend is ever done, and no value is invented for a field the user didn't touch.
 */

export const CONTEXT_TEXT_FIELDS = [
  "business_name",
  "category",
  "description",
  "brand_tone",
  "language",
  "brand_instructions",
  "sign_off",
  "escalation_contact",
  // GMB-10H-6: the location's default IANA timezone for new one-time schedules/recurring series
  // (`GmbBusinessContext.time_zone`). Nullable, no server-side default to invent (unlike `language`'s
  // "en") — so it behaves exactly like every other plain nullable string field here: untouched -> omitted,
  // edited -> the new value, emptied -> explicit `null`. No special-casing needed.
  "time_zone",
] as const;

export const CONTEXT_LIST_FIELDS = ["forbidden_topics", "preferred_phrases"] as const;

export type ContextTextField = (typeof CONTEXT_TEXT_FIELDS)[number];
export type ContextListField = (typeof CONTEXT_LIST_FIELDS)[number];

/** Every input is a string in the form; list fields are one entry per line. */
export type ContextFormValues = Record<ContextTextField | ContextListField, string>;

const normText = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
};

export const linesToList = (s: string): string[] =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

const listToLines = (a: string[] | null | undefined): string => (a ?? []).join("\n");

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Form values for a server context. `null` (nothing saved yet) gives a fully empty form —
 * `language` included: the server's "en" default is not pre-filled on the user's behalf. */
export function contextToFormValues(context: GmbBusinessContext | null): ContextFormValues {
  return {
    business_name: context?.business_name ?? "",
    category: context?.category ?? "",
    description: context?.description ?? "",
    brand_tone: context?.brand_tone ?? "",
    language: context?.language ?? "",
    brand_instructions: context?.brand_instructions ?? "",
    forbidden_topics: listToLines(context?.forbidden_topics),
    preferred_phrases: listToLines(context?.preferred_phrases),
    sign_off: context?.sign_off ?? "",
    escalation_contact: context?.escalation_contact ?? "",
    // GMB-10H-6: `null` (never set) maps to the same explicit-unset "" every other field uses — never
    // the browser's zone, never a hardcoded default.
    time_zone: context?.time_zone ?? "",
  };
}

/**
 * The PUT body for the fields that differ from `baseline`. Returns `{}` when nothing changed — callers
 * must treat that as "nothing to save" and never send it.
 *
 * `language` follows the same rule as every other text field: untouched → omitted, edited → the new
 * string, emptied → an explicit `null` (the request allows it; omitting would silently keep the old
 * value). The server may answer a clear with its non-null default ("en") — the response is authoritative.
 */
export function buildContextUpdate(
  values: ContextFormValues,
  baseline: GmbBusinessContext | null,
): GmbBusinessContextInput {
  const out: GmbBusinessContextInput = {};

  for (const field of CONTEXT_TEXT_FIELDS) {
    const next = normText(values[field]);
    if (next !== normText(baseline?.[field])) out[field] = next;
  }

  for (const field of CONTEXT_LIST_FIELDS) {
    const next = linesToList(values[field]);
    const prev = baseline?.[field] ?? [];
    if (!sameList(next, prev)) out[field] = next.length > 0 ? next : null;
  }

  return out;
}
