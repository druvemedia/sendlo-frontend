export type GmbDeepLinkState = Partial<{
  account: string;
  section: "connection" | "locations" | "reviews" | "posts" | "post-series" | "audit";
  location: string;
  review: string;
  post: string;
  series: string;
  audit: string;
}>;

/**
 * The `/gmb?account=&section=&location=&review=&post=&series=&audit=` workspace URL for a bookmarkable deep
 * link. Built with URLSearchParams so a path segment such as `x%26post=evil` (which Next decodes to
 * `x&post=evil`) stays one value instead of injecting extra parameters. Ids are only routing hints — the
 * server decides whether they still exist — and nothing here touches browser storage or the network.
 */
export function gmbDeepLinkHref(state: GmbDeepLinkState): string {
  const sp = new URLSearchParams();
  for (const key of ["account", "section", "location", "review", "post", "series", "audit"] as const) {
    const value = state[key];
    if (value) sp.set(key, value);
  }
  const qs = sp.toString();
  return qs ? `/gmb?${qs}` : "/gmb";
}
