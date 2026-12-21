import type { Page } from "@playwright/test";
import { LOCATION_IDS, gmbSamples, sampleFor } from "../src/test/business-analytics/samples";

/** TEST INFRASTRUCTURE ONLY. An owner session plus the recorded analytics answers; nothing leaves the test host. */

const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";
export const NOW = new Date("2026-12-21T04:00:00Z");
export { LOCATION_IDS };

export type Scenario = "full" | "not_connected" | "error" | "loading";

export async function installAnalyticsMock(page: Page, scenario: Scenario = "full") {
  const unmocked: string[] = [];
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => {
    localStorage.setItem("sendlo_refresh_token", "e2e-refresh");
    localStorage.setItem("sendlo_remember", "1");
  });
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const answer = (data: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ success: status < 400, message: status < 400 ? "Success" : "Failed", data, errors: [], metadata: null }),
      });
    if (path === "/auth/refresh") return answer({ access_token: FAR_FUTURE_JWT, refresh_token: "e2e-refresh" });
    if (path === "/auth/me") return answer({ id: "u-1", name: "Owner One", email: "owner@example.com", email_verified: true, phone_verified: true });
    if (path === "/notifications/unread-count") return answer({ count: 0 });
    if (path.startsWith("/notifications")) return answer([]);
    if (path === "/usage/summary") return answer({ plan: null, limits: {}, usage: {} });
    if (path === "/analytics/events") return answer({ accepted: 1, stored: 1 });
    if (path === "/accounts") return answer([{ id: "ig-1", connected: true, username: "skylinedental" }]);
    if (scenario === "loading" && path !== "/gmb/analytics/locations" && sampleFor(path, url.searchParams)) return; // never answered
    if (scenario === "error" && path === "/gmb/analytics/performance") return answer(null, 404);
    if (scenario === "not_connected" && path === "/gmb/analytics/locations")
      return answer({ ...gmbSamples.locations, accounts: { total: 0, connected: 0 }, locations: [] });
    const data = sampleFor(path, url.searchParams);
    if (data !== undefined) return answer(data);
    unmocked.push(path);
    return answer(null, 404);
  });
  return { unmocked };
}
