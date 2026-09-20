import { describe, it, expect } from "vitest";
import { NAV_GROUPS, isWorkspaceRoute } from "@/components/layout/nav-items";

describe("GMB navigation", () => {
  it("registers Google Business under Communication, next to Reviews, as an enabled link to /gmb", () => {
    const communication = NAV_GROUPS.find((g) => g.label === "Communication");
    const labels = communication?.items.map((i) => i.label);
    expect(labels).toContain("Reviews");
    const gmb = communication?.items.find((i) => i.href === "/gmb");
    expect(gmb).toMatchObject({ label: "Google Business", enabled: true });
  });

  it("collapses the app sidebar to the rail on /gmb routes, like /reviews and /instagram", () => {
    expect(isWorkspaceRoute("/gmb")).toBe(true);
    expect(isWorkspaceRoute("/gmb?account=a1&section=locations")).toBe(true);
    expect(isWorkspaceRoute("/reviews")).toBe(true);
    expect(isWorkspaceRoute("/dashboard")).toBe(false);
  });
});
