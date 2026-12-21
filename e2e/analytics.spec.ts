import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { installAnalyticsMock, LOCATION_IDS } from "./analyticsOwnerMock";

/** Task 16: `/analytics` in a real browser, on answers recorded from the real endpoints. */

/** The section is there with its figures: nothing says "Loading" any more. */
async function openSection(page: Page, section: string) {
  await page.goto(`/analytics?section=${section}`);
  await expect(page.locator("main").getByRole("region").first()).toBeVisible();
  await expect(page.locator("main").getByRole("status").filter({ hasText: "Loading" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
}

const SECTIONS = ["overview", "google", "reviews", "posts", "qr", "engagement", "automation", "compare"];

test("sections and filters keep their state in the address", async ({ page }) => {
  const { unmocked } = await installAnalyticsMock(page);
  await page.goto("/analytics");
  await expect(page.getByRole("region", { name: "Profile impressions", exact: true })).toContainText("4,771");
  await expect(page.locator(".recharts-line").first()).toBeAttached();
  await page.getByRole("combobox", { name: "Location" }).selectOption(LOCATION_IDS.vashi);
  await page.getByRole("navigation", { name: "Analytics sections" }).getByRole("button", { name: "Reviews" }).click();
  await expect(page).toHaveURL(new RegExp(`location=${LOCATION_IDS.vashi}.*section=reviews`));
  await page.reload();
  await expect(page.getByRole("region", { name: "Waiting for a reply" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Location" })).toHaveValue(LOCATION_IDS.vashi);
  expect(unmocked).toEqual([]);
});

for (const width of [320, 375, 768, 1280]) {
  test(`no sideways scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await installAnalyticsMock(page);
    for (const section of SECTIONS) {
      await openSection(page, section);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, section).toBeLessThanOrEqual(client + 1);
    }
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`@a11y ${colorScheme}`, () => {
    test.use({ colorScheme });
    for (const section of SECTIONS) {
      test(`analytics ${section}`, async ({ page }) => {
        await installAnalyticsMock(page);
        await openSection(page, section);
        const { violations } = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`)).toEqual([]);
      });
    }
  });

  test.describe(`@screens analytics ${colorScheme}`, () => {
    test.use({ colorScheme });
    for (const [device, width] of [["phone", 390], ["tablet", 820], ["desktop", 1440]] as const) {
      test(`${device} ${colorScheme}`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "chromium", "sizes are set here");
        await page.setViewportSize({ width, height: 900 });
        await installAnalyticsMock(page);
        for (const section of colorScheme === "light" ? SECTIONS : ["overview"]) {
          await openSection(page, section);
          await page.waitForTimeout(300);
          await page.screenshot({ path: testInfo.outputPath(`${section}-${device}-${colorScheme}.png`), fullPage: true });
        }
      });
    }
  });
}

test.describe("@screens analytics states", () => {
  for (const scenario of ["not_connected", "error", "loading"] as const) {
    test(scenario, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "one size is enough");
      await installAnalyticsMock(page, scenario);
      await page.goto("/analytics");
      await page.waitForTimeout(1500);
      await page.screenshot({ path: testInfo.outputPath(`state-${scenario}.png`), fullPage: true });
    });
  }
});
