import { test, expect, type Page } from "@playwright/test";
import { GmbOwnerMock } from "./gmbOwnerMock";

/**
 * GMB-HARDEN-2, browser-level guards that cannot be proven at the vitest/model layer (real browser navigation, real
 * `fetch`, real network-abort semantics). Model-level coverage (golden fixtures, negative paths, red-on-old-code
 * proofs) lives in `src/test/gmb-contract/*.test.ts`. This file never touches `e2e/gmb.spec.ts`.
 */

async function start(page: Page) {
  const mock = new GmbOwnerMock();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await mock.install(page);
  return { mock, errors };
}

test.describe("STEP 10 — no real API escape", () => {
  test("a request to a known real host outside /api/v1 is aborted, never answered as GMB data, and recorded", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto("/gmb?account=acc-1");

    const outcome = await page.evaluate(async () => {
      try {
        await fetch("https://api.sendlo.app/some/real/endpoint");
        return "did-not-throw";
      } catch (e) {
        return String(e);
      }
    });

    expect(outcome).not.toBe("did-not-throw"); // a real fetch to that host must fail, never resolve as if answered
    expect(mock.escapes).toContain("https://api.sendlo.app/some/real/endpoint");
    expect(() => mock.assertNoViolations()).toThrow(/request_escaped_the_mock/);
  });

  test("a request to a real Google host is aborted the same way", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto("/gmb?account=acc-1");
    await page.evaluate(() => fetch("https://oauth2.googleapis.com/token").catch(() => undefined));
    expect(mock.escapes.some((u) => u.includes("oauth2.googleapis.com"))).toBe(true);
  });

  test("an unknown /api/v1/gmb route is refused loudly (a real 404), never silently passed through", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto("/gmb?account=acc-1");

    const result = await page.evaluate(async () => {
      const res = await fetch("/api/v1/gmb/frobnicate");
      return { status: res.status, body: await res.json() };
    });

    expect(result.status).toBe(404);
    expect(result.body.success).toBe(false);
    expect(mock.violations.some((v) => v.kind === "unknown_gmb_route" && v.path === "/gmb/frobnicate")).toBe(true);
  });

  test("the OAuth callback is a real browser NAVIGATION target, never fetched by the app itself", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto("/gmb?account=acc-1");
    await page.evaluate(() => fetch("/api/v1/gmb/oauth/callback?gmb=connected").catch(() => undefined));
    expect(mock.callbackHits).toBeGreaterThan(0);
    expect(() => mock.assertNoViolations()).toThrow(/oauth_callback_fetched/);
  });
});

test.describe("STEP 14-F — an uncaught page error fails the run", () => {
  test("the pageerror guard itself: an injected uncaught error is captured, not silently dropped", async ({ page }) => {
    const { errors } = await start(page);
    await page.goto("/gmb?account=acc-1");
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error("GMB-HARDEN-2 injected pageerror — proves the guard fires");
      }, 0);
    });
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain("GMB-HARDEN-2 injected pageerror");
  });
});

test.describe("STEP 15 — end-to-end red proof: a full happy path is contract-clean", () => {
  test("connect → locations → context → reviews → posts records zero frontend-contract violations and zero page errors", async ({ page }) => {
    const { mock, errors } = await start(page);
    mock.seedReviews("loc-1", 1);
    mock.seedPost({ id: "post-1", gmb_location_id: "loc-1" });

    await page.goto("/gmb?account=acc-1&section=locations");
    await page.getByRole("link", { name: /acme coffee/i }).click();
    await expect(page.getByText("Acme Coffee")).toBeVisible();

    await page.goto("/gmb?account=acc-1&section=reviews&location=loc-1");
    await expect(page.getByText("Reviewer 1").first()).toBeVisible();

    await page.goto("/gmb?account=acc-1&section=posts&location=loc-1");
    await expect(page.getByText("Autumn menu").first()).toBeVisible();

    expect(errors).toEqual([]);
    expect(() => mock.assertNoViolations()).not.toThrow();
  });
});
