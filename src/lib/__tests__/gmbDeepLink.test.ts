import { describe, it, expect, vi, beforeEach } from "vitest";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));

import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";
import AccountShim from "@/app/(protected)/gmb/accounts/[accountId]/page";
import LocationShim from "@/app/(protected)/gmb/accounts/[accountId]/locations/[locationId]/page";
import LocationReviewsShim from "@/app/(protected)/gmb/accounts/[accountId]/locations/[locationId]/reviews/page";
import ReviewShim from "@/app/(protected)/gmb/accounts/[accountId]/locations/[locationId]/reviews/[reviewId]/page";
import LocationPostsShim from "@/app/(protected)/gmb/accounts/[accountId]/locations/[locationId]/posts/page";
import PostShim from "@/app/(protected)/gmb/accounts/[accountId]/locations/[locationId]/posts/[postId]/page";

const parse = (href: string) => {
  const [path, qs] = href.split("?");
  return { path, params: Object.fromEntries(new URLSearchParams(qs ?? "")) };
};

beforeEach(() => redirect.mockClear());

describe("gmbDeepLinkHref", () => {
  it("builds the workspace URL from the logical state and skips empty values", () => {
    expect(parse(gmbDeepLinkHref({ account: "a1", section: "reviews", location: "l1", review: "r1" }))).toEqual({
      path: "/gmb",
      params: { account: "a1", section: "reviews", location: "l1", review: "r1" },
    });
    expect(gmbDeepLinkHref({})).toBe("/gmb");
    expect(parse(gmbDeepLinkHref({ account: "a1", location: undefined })).params).toEqual({ account: "a1" });
  });

  it("a hostile path segment stays a single value — it cannot inject extra parameters or change the section", () => {
    const evil = "x&section=posts&post=evil#frag";
    const { params } = parse(gmbDeepLinkHref({ account: evil, section: "locations" }));
    expect(params.account).toBe(evil);
    expect(params.section).toBe("locations");
    expect(params.post).toBeUndefined();
  });

  it("always points at the internal /gmb workspace (never another origin)", () => {
    expect(gmbDeepLinkHref({ account: "//evil.example" }).startsWith("/gmb?")).toBe(true);
  });
});

describe("deep-link shims translate a bookmarkable path into the workspace URL state", () => {
  const p = <T extends object>(v: T) => ({ params: Promise.resolve(v) });

  it("/gmb/accounts/{a}", async () => {
    await AccountShim(p({ accountId: "a1" }));
    expect(parse(redirect.mock.calls[0][0])).toEqual({ path: "/gmb", params: { account: "a1", section: "locations" } });
  });

  it("…/locations/{l}", async () => {
    await LocationShim(p({ accountId: "a1", locationId: "l1" }));
    expect(parse(redirect.mock.calls[0][0]).params).toEqual({ account: "a1", section: "locations", location: "l1" });
  });

  it("…/locations/{l}/reviews", async () => {
    await LocationReviewsShim(p({ accountId: "a1", locationId: "l1" }));
    expect(parse(redirect.mock.calls[0][0]).params).toEqual({ account: "a1", section: "reviews", location: "l1" });
  });

  it("…/reviews/{r}", async () => {
    await ReviewShim(p({ accountId: "a1", locationId: "l1", reviewId: "r1" }));
    expect(parse(redirect.mock.calls[0][0]).params).toEqual({ account: "a1", section: "reviews", location: "l1", review: "r1" });
  });

  it("…/locations/{l}/posts", async () => {
    await LocationPostsShim(p({ accountId: "a1", locationId: "l1" }));
    expect(parse(redirect.mock.calls[0][0]).params).toEqual({ account: "a1", section: "posts", location: "l1" });
  });

  it("…/posts/{p}", async () => {
    await PostShim(p({ accountId: "a1", locationId: "l1", postId: "p1" }));
    expect(parse(redirect.mock.calls[0][0]).params).toEqual({ account: "a1", section: "posts", location: "l1", post: "p1" });
  });

  it("a crafted id cannot smuggle a different section into the redirect", async () => {
    await ReviewShim(p({ accountId: "a1", locationId: "l1", reviewId: "r1&section=posts" }));
    const { params } = parse(redirect.mock.calls[0][0]);
    expect(params.section).toBe("reviews");
    expect(params.review).toBe("r1&section=posts");
  });

  it("the shims touch neither the network nor browser storage", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    await ReviewShim(p({ accountId: "a1", locationId: "l1", reviewId: "r1" }));
    await PostShim(p({ accountId: "a1", locationId: "l1", postId: "p1" }));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    setItem.mockRestore();
  });
});
