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

/** GAP-3: `/review/reviews` (GOOGLE branch) vs `/review/feedback` (PRIVATE
 * branch) are two distinct server resources — the tab choice IS the branch
 * filter, not a query param sent to either endpoint. */
export type InboxTab = "reviews" | "feedback";
export const INBOX_TABS: InboxTab[] = ["reviews", "feedback"];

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
  // FRONTEND-4: the Questionnaires section drills down by (service, draft version).
  const service = params.get("service") ?? undefined;
  const version = params.get("version") ?? undefined;

  // GAP-3: the Inbox section's own filter state. `location`/`campaign` above
  // are reused as-is (same semantic meaning, same params) — only the fields
  // unique to the inbox get new param names.
  const rawInboxTab = params.get("inboxTab") ?? "reviews";
  const inboxTab: InboxTab = (INBOX_TABS.includes(rawInboxTab as InboxTab) ? rawInboxTab : "reviews") as InboxTab;
  const rawRating = params.get("rating");
  const rating = rawRating && /^[1-5]$/.test(rawRating) ? Number(rawRating) : undefined;
  const dateFrom = params.get("dateFrom") ?? undefined;
  const dateTo = params.get("dateTo") ?? undefined;
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const buildHref = useCallback(
    (
      next: Partial<{
        business: string;
        section: ReviewSection;
        location: string | null;
        campaign: string | null;
        service: string | null;
        version: string | null;
        inboxTab: InboxTab;
        rating: number | null;
        dateFrom: string | null;
        dateTo: string | null;
        page: number | null;
      }>,
    ) => {
      const sp = new URLSearchParams(params.toString());
      if (next.business !== undefined) sp.set("business", next.business);
      if (next.section !== undefined) sp.set("section", next.section);
      if (next.location === null) sp.delete("location");
      else if (next.location !== undefined) sp.set("location", next.location);
      if (next.campaign === null) sp.delete("campaign");
      else if (next.campaign !== undefined) sp.set("campaign", next.campaign);
      if (next.service === null) sp.delete("service");
      else if (next.service !== undefined) sp.set("service", next.service);
      if (next.version === null) sp.delete("version");
      else if (next.version !== undefined) sp.set("version", next.version);
      if (next.inboxTab !== undefined) sp.set("inboxTab", next.inboxTab);
      if (next.rating === null) sp.delete("rating");
      else if (next.rating !== undefined) sp.set("rating", String(next.rating));
      if (next.dateFrom === null) sp.delete("dateFrom");
      else if (next.dateFrom !== undefined) sp.set("dateFrom", next.dateFrom);
      if (next.dateTo === null) sp.delete("dateTo");
      else if (next.dateTo !== undefined) sp.set("dateTo", next.dateTo);
      if (next.page === null || next.page === 1) sp.delete("page");
      else if (next.page !== undefined) sp.set("page", String(next.page));
      // Changing business or section always clears every drill-down param.
      if (next.business !== undefined || next.section !== undefined) {
        if (next.location === undefined) sp.delete("location");
        if (next.campaign === undefined) sp.delete("campaign");
        if (next.service === undefined) sp.delete("service");
        if (next.version === undefined) sp.delete("version");
        if (next.inboxTab === undefined) sp.delete("inboxTab");
        if (next.rating === undefined) sp.delete("rating");
        if (next.dateFrom === undefined) sp.delete("dateFrom");
        if (next.dateTo === undefined) sp.delete("dateTo");
        if (next.page === undefined) sp.delete("page");
      }
      // Changing the selected service clears the version under it.
      if (next.service !== undefined && next.version === undefined) sp.delete("version");
      // Any inbox filter change resets pagination — a new result set means
      // page 2 of the OLD filter no longer means anything.
      if (
        next.page === undefined &&
        (next.inboxTab !== undefined ||
          next.location !== undefined ||
          next.campaign !== undefined ||
          next.rating !== undefined ||
          next.dateFrom !== undefined ||
          next.dateTo !== undefined)
      ) {
        sp.delete("page");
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

  return {
    business,
    section,
    location,
    campaign,
    service,
    version,
    inboxTab,
    rating,
    dateFrom,
    dateTo,
    page,
    buildHref,
    go,
  };
}
