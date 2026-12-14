"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GMB_POST_LIST_VIEWS, type GmbPostListView } from "@/types/gmb";

export type GmbSection = "connection" | "locations" | "reviews" | "posts" | "post-series" | "photos" | "audit" | "actions";
export const GMB_SECTIONS: GmbSection[] = [
  "connection",
  "locations",
  "reviews",
  "posts",
  "post-series",
  "photos",
  "audit",
  "actions",
];

/**
 * The `/gmb` workspace state lives entirely in the URL query
 * (`?account=&section=&location=&review=&post=&series=&page=`), the same pattern as `/reviews`
 * (`useReviewParams`). Ids here are only ever routing hints — the server decides what exists (a
 * `?location=` that isn't on the account falls back to a valid one, see `useActiveGmbLocation`; a stale
 * `?review=`/`?post=`/`?series=` resolves to "no longer available"). The only thing ever kept in browser
 * storage is the last-used location id per Google account — never a review, post, reply or series.
 *
 * GMB-10H-4: `series` (which recurring series is open, for the `post-series` section's detail view) is
 * added alongside the existing `review`/`post` drill-down params, with the exact same clearing rules —
 * a section/account/location change or a page turn closes it, just like the other two.
 *
 * GMB-AUDIT-1: `audit` (the deep audit open in the `audit` section) follows the same rules, so a reload
 * keeps the audit on screen while a location switch never shows one location's audit under another.
 */
export function useGmbParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const account = params.get("account") ?? undefined;
  const rawSection = params.get("section") ?? "locations";
  const section = (GMB_SECTIONS.includes(rawSection as GmbSection) ? rawSection : "locations") as GmbSection;
  const location = params.get("location") ?? undefined;
  const review = params.get("review") ?? undefined;
  const post = params.get("post") ?? undefined;
  const series = params.get("series") ?? undefined;
  const audit = params.get("audit") ?? undefined;
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  // POST-MGMT-1: the posts list view; an unknown value falls back to "all".
  const rawPostView = params.get("postView");
  const postView = (GMB_POST_LIST_VIEWS.includes(rawPostView as GmbPostListView) ? rawPostView : "all") as GmbPostListView;

  const buildHref = useCallback(
    (
      next: Partial<{
        account: string;
        section: GmbSection;
        location: string | null;
        review: string | null;
        post: string | null;
        series: string | null;
        audit: string | null;
        page: number | null;
        postView: GmbPostListView | null;
      }>,
    ) => {
      const sp = new URLSearchParams(params.toString());
      if (next.account !== undefined) sp.set("account", next.account);
      if (next.section !== undefined) sp.set("section", next.section);
      if (next.location === null) sp.delete("location");
      else if (next.location !== undefined) sp.set("location", next.location);
      if (next.review === null) sp.delete("review");
      else if (next.review !== undefined) sp.set("review", next.review);
      if (next.post === null) sp.delete("post");
      else if (next.post !== undefined) sp.set("post", next.post);
      if (next.series === null) sp.delete("series");
      else if (next.series !== undefined) sp.set("series", next.series);
      if (next.audit === null) sp.delete("audit");
      else if (next.audit !== undefined) sp.set("audit", next.audit);
      if (next.page === null || next.page === 1) sp.delete("page");
      else if (next.page !== undefined) sp.set("page", String(next.page));
      if (next.postView === null || next.postView === "all") sp.delete("postView");
      else if (next.postView !== undefined) sp.set("postView", next.postView);
      // A different posts view is a fresh list: first page, no open post.
      if (next.postView !== undefined) {
        if (next.page === undefined) sp.delete("page");
        if (next.post === undefined) sp.delete("post");
      }
      // Changing account or section drops the posts view; a location switch keeps it.
      if ((next.account !== undefined || next.section !== undefined) && next.postView === undefined) {
        sp.delete("postView");
      }

      // Changing account or section always clears the drill-down.
      if ((next.account !== undefined || next.section !== undefined) && next.location === undefined) {
        sp.delete("location");
      }
      // Changing account, section or location starts a fresh list: no open review/post/series, first page.
      if (next.account !== undefined || next.section !== undefined || next.location !== undefined) {
        if (next.review === undefined) sp.delete("review");
        if (next.post === undefined) sp.delete("post");
        if (next.series === undefined) sp.delete("series");
        if (next.audit === undefined) sp.delete("audit");
        if (next.page === undefined) sp.delete("page");
      }
      // Turning the page closes any open review, post or series.
      if (next.page !== undefined) {
        if (next.review === undefined) sp.delete("review");
        if (next.post === undefined) sp.delete("post");
        if (next.series === undefined) sp.delete("series");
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

  return { account, section, location, review, post, series, audit, page, postView, buildHref, go };
}
