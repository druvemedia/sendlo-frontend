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

describe("useGmbParams — posts", () => {
  it("parses ?post= and accepts the posts section", () => {
    search = "account=a&section=posts&location=l&post=p&page=2";
    expect(renderHook(() => useGmbParams()).result.current).toMatchObject({ section: "posts", post: "p", page: 2 });
  });

  it("opening a post keeps location + page; closing (post: null) leaves them", () => {
    const cur = "account=a&section=posts&location=l&page=3";
    const open = hrefFor(cur, { post: "p9" });
    expect(open.get("post")).toBe("p9");
    expect(open.get("page")).toBe("3");
    const closed = hrefFor(`${cur}&post=p9`, { post: null });
    expect(closed.has("post")).toBe(false);
    expect(closed.get("location")).toBe("l");
    expect(closed.get("page")).toBe("3");
  });

  it("changing location, section or account clears the open post and page", () => {
    const cur = "account=a&section=posts&location=l1&post=p&page=3";
    for (const next of [{ location: "l2" }, { section: "reviews" as const }, { account: "b" }]) {
      const sp = hrefFor(cur, next);
      expect(sp.has("post")).toBe(false);
      expect(sp.has("page")).toBe(false);
    }
  });

  it("turning the page closes an open post (and an open review)", () => {
    const sp = hrefFor("account=a&section=posts&location=l&post=p&review=r", { page: 2 });
    expect(sp.get("page")).toBe("2");
    expect(sp.has("post")).toBe(false);
    expect(sp.has("review")).toBe(false);
  });
});
