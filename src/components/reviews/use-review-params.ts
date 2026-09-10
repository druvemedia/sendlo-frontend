"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type ReviewSection =
  | "overview"
  | "locations"
  | "services"
  | "context"
  | "questionnaires"
  | "inbox";

export const REVIEW_SECTIONS: ReviewSection[] = [
  "overview",
  "locations",
  "services",
  "context",
  "questionnaires",
  "inbox",
];

/**
 * The `/reviews` workspace state lives entirely in the URL query
 * (`?business=&section=&location=&campaign=`) so deep links, back/forward and
 * the browser refresh all "just work" — the same pattern `/instagram` uses for
 * `?section=`. This hook reads that state and produces updater links.
 */
export function useReviewParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const business = params.get("business") ?? undefined;
  const rawSection = params.get("section") ?? "overview";
  const section = (REVIEW_SECTIONS.includes(rawSection as ReviewSection) ? rawSection : "overview") as ReviewSection;
  const location = params.get("location") ?? undefined;
  const campaign = params.get("campaign") ?? undefined;

  const buildHref = useCallback(
    (next: Partial<{ business: string; section: ReviewSection; location: string | null; campaign: string | null }>) => {
      const sp = new URLSearchParams(params.toString());
      if (next.business !== undefined) sp.set("business", next.business);
      if (next.section !== undefined) sp.set("section", next.section);
      if (next.location === null) sp.delete("location");
      else if (next.location !== undefined) sp.set("location", next.location);
      if (next.campaign === null) sp.delete("campaign");
      else if (next.campaign !== undefined) sp.set("campaign", next.campaign);
      // Changing business or section always clears the drill-down.
      if (next.business !== undefined || next.section !== undefined) {
        if (next.location === undefined) sp.delete("location");
        if (next.campaign === undefined) sp.delete("campaign");
      }
      const qs = sp.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [params, pathname],
  );

  const go = useCallback(
    (next: Parameters<typeof buildHref>[0]) => router.replace(buildHref(next), { scroll: false }),
    [buildHref, router],
  );

  return { business, section, location, campaign, buildHref, go };
}
