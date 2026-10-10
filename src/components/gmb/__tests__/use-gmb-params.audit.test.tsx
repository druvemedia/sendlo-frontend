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

describe("useGmbParams — deep audit", () => {
  it("parses ?audit= and accepts the audit section", () => {
    search = "account=a&section=audit&location=l&audit=x";
    expect(renderHook(() => useGmbParams()).result.current).toMatchObject({ section: "audit", audit: "x", location: "l" });
  });

  it("opening and closing an audit keeps the location", () => {
    const open = hrefFor("account=a&section=audit&location=l", { audit: "x" });
    expect(open.get("audit")).toBe("x");
    expect(open.get("location")).toBe("l");
    const closed = hrefFor("account=a&section=audit&location=l&audit=x", { audit: null });
    expect(closed.has("audit")).toBe(false);
    expect(closed.get("location")).toBe("l");
  });

  it("changing location, section or account closes the open audit", () => {
    for (const next of [{ location: "l2" }, { section: "posts" as const }, { account: "b" }]) {
      expect(hrefFor("account=a&section=audit&location=l1&audit=x", next).has("audit")).toBe(false);
    }
  });

  it("an explicit audit survives a location change (link canonicalisation)", () => {
    const sp = hrefFor("account=a&section=audit&audit=x", { location: "l1", audit: "x" });
    expect(sp.get("audit")).toBe("x");
    expect(sp.get("location")).toBe("l1");
  });
});
