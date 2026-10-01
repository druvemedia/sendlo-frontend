import { linesToList } from "@/lib/gmbContextForm";
import type { GmbServiceSource } from "@/types/gmb";

/** Mirrors gmb-service's own limits (`app/schemas/owner_service.py`); the server re-validates regardless. */
export const OWNER_SERVICE_NAME_MAX = 255;
export const OWNER_SERVICE_DESCRIPTION_MAX = 300;
export const OWNER_SERVICES_PER_REQUEST_MAX = 50;

export const SERVICE_SOURCE_LABELS: Record<GmbServiceSource, string> = {
  GOOGLE: "From your Google Business Profile",
  OWNER: "Added by you",
  BOTH: "Google + added by you",
};

export function serviceSourceLabel(source: string): string {
  return (SERVICE_SOURCE_LABELS as Record<string, string>)[source] ?? source;
}

/** Collapses whitespace like the server does, so the client's duplicate check matches the server's. */
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();

export interface ParsedServiceList {
  /** Unique (case-insensitive) names, in paste order. */
  names: string[];
  /** Lines repeated within the paste itself (the server also skips names that already exist). */
  duplicates: string[];
  /** Lines longer than the name limit — the request would be rejected, so nothing is sent. */
  tooLong: string[];
}

/** One service per line, the same parsing as the business-context list fields: trimmed, blank lines ignored. */
export function parseServiceList(text: string): ParsedServiceList {
  const names: string[] = [];
  const duplicates: string[] = [];
  const tooLong: string[] = [];
  const seen = new Set<string>();
  for (const raw of linesToList(text)) {
    const name = normalize(raw);
    if (!name) continue;
    if (name.length > OWNER_SERVICE_NAME_MAX) {
      tooLong.push(name);
      continue;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      duplicates.push(name);
      continue;
    }
    seen.add(key);
    names.push(name);
  }
  return { names, duplicates, tooLong };
}
