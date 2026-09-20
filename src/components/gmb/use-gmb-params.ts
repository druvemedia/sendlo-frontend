"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type GmbSection = "connection" | "locations" | "reviews" | "posts";
export const GMB_SECTIONS: GmbSection[] = ["connection", "locations", "reviews", "posts"];

/**
 * The `/gmb` workspace state lives entirely in the URL query
 * (`?account=&section=&location=&review=&post=&page=`), the same pattern as `/reviews` (`useReviewParams`).
 * Ids here are only ever routing hints — the server decides what exists (a `?location=` that isn't on the
 * account falls back to a valid one, see `useActiveGmbLocation`; a stale `?review=` or `?post=` resolves to
 * "no longer available"). The only thing ever kept in browser storage is the last-used location id per
 * Google account — never a review, post or reply.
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
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const buildHref = useCallback(
    (
      next: Partial<{
        account: string;
        section: GmbSection;
        location: string | null;
        review: string | null;
        post: string | null;
        page: number | null;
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
      if (next.page === null || next.page === 1) sp.delete("page");
      else if (next.page !== undefined) sp.set("page", String(next.page));

      // Changing account or section always clears the drill-down.
      if ((next.account !== undefined || next.section !== undefined) && next.location === undefined) {
        sp.delete("location");
      }
      // Changing account, section or location starts a fresh list: no open review/post, first page.
      if (next.account !== undefined || next.section !== undefined || next.location !== undefined) {
        if (next.review === undefined) sp.delete("review");
        if (next.post === undefined) sp.delete("post");
        if (next.page === undefined) sp.delete("page");
      }
      // Turning the page closes any open review or post.
      if (next.page !== undefined) {
        if (next.review === undefined) sp.delete("review");
        if (next.post === undefined) sp.delete("post");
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

  return { account, section, location, review, post, page, buildHref, go };
}
