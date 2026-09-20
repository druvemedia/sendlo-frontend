import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { useGmbParams } from "@/components/gmb/use-gmb-params";

const hrefFor = (current: string, next: Parameters<ReturnType<typeof useGmbParams>["buildHref"]>[0]) => {
  search = current;
  const { result } = renderHook(() => useGmbParams());
  return new URLSearchParams(result.current.buildHref(next).split("?")[1] ?? "");
};

describe("useGmbParams", () => {
  it("parses review and page (page defaults to 1, junk falls back)", () => {
    search = "account=a&section=reviews&location=l&review=r&page=3";
    const { result } = renderHook(() => useGmbParams());
    expect(result.current).toMatchObject({ account: "a", section: "reviews", location: "l", review: "r", page: 3 });
    search = "page=abc";
    expect(renderHook(() => useGmbParams()).result.current.page).toBe(1);
    search = "page=-2";
    expect(renderHook(() => useGmbParams()).result.current.page).toBe(1);
    search = "section=bogus";
    expect(renderHook(() => useGmbParams()).result.current.section).toBe("locations");
  });

  it("changing the location, section or account clears the open review and page", () => {
    const cur = "account=a&section=reviews&location=l1&review=r&page=3";
    for (const next of [{ location: "l2" }, { section: "locations" as const }, { account: "b" }]) {
      const sp = hrefFor(cur, next);
      expect(sp.has("review")).toBe(false);
      expect(sp.has("page")).toBe(false);
    }
  });

  it("opening a review keeps the page (so Back returns to it); turning the page closes any review", () => {
    const cur = "account=a&section=reviews&location=l&page=2";
    const open = hrefFor(cur, { review: "r9" });
    expect(open.get("review")).toBe("r9");
    expect(open.get("page")).toBe("2");
    const turned = hrefFor(`${cur}&review=r9`, { page: 3 });
    expect(turned.get("page")).toBe("3");
    expect(turned.has("review")).toBe(false);
    expect(hrefFor(cur, { page: 1 }).has("page")).toBe(false);
  });

  it("closing a review (review: null) leaves the location and page", () => {
    const sp = hrefFor("account=a&section=reviews&location=l&review=r&page=2", { review: null });
    expect(sp.has("review")).toBe(false);
    expect(sp.get("location")).toBe("l");
    expect(sp.get("page")).toBe("2");
  });

  it("linking straight to a location's reviews sets section + location and starts fresh", () => {
    const sp = hrefFor("account=a&section=locations&location=old&review=x&page=4", { section: "reviews", location: "new" });
    expect(sp.get("section")).toBe("reviews");
    expect(sp.get("location")).toBe("new");
    expect(sp.has("review")).toBe(false);
    expect(sp.has("page")).toBe(false);
  });
});
