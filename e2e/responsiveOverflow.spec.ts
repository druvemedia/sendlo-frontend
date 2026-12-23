import { test, expect } from "@playwright/test";
import { ReviewOwnerMock } from "./reviewOwnerMock";

/**
 * FRONTEND-6 release audit — regression coverage for the exact class of bug fixed in
 * FRONTEND-3-MOBILE-FIX (`channel-workspace-layout.tsx`'s tab strip forcing a
 * horizontal page scroll on narrow viewports, which desynced Chromium's mobile
 * layout/visual viewport and broke click delivery). Checked at every width the
 * audit named plus the Pixel 7 default; both the workspace shell and the
 * FRONTEND-4 analytics page (its own hand-rolled tablist) are covered.
 */
const WIDTHS = [320, 360, 375, 390, 412];

const URLS = [
  "/reviews?business=b-seed&section=overview",
  "/reviews?business=b-seed&section=locations",
  "/reviews?business=b-seed&section=services",
  "/reviews?business=b-seed&section=context",
  "/reviews?business=b-seed&section=questionnaires",
  // GAP-3: the inbox's filter bar (4 fields) + pagination controls.
  "/reviews?business=b-seed&section=inbox",
  "/reviews/analytics?business=b-seed",
  // GAP-5: the niche picker on the business form.
  "/reviews/businesses/new",
  // W1: the notification inbox (empty here: this mock answers every notification call with nothing).
  "/notifications",
];

test.describe("no horizontal page overflow at narrow widths", () => {
  for (const width of WIDTHS) {
    test(`workspace + analytics @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const mock = new ReviewOwnerMock({ seedBusiness: true });
      await mock.install(page);

      for (const url of URLS) {
        await page.goto(url);
        await page.waitForLoadState("networkidle");
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `${url} @ ${width}px: scrollWidth=${overflow.scrollWidth} clientWidth=${overflow.clientWidth}`,
        ).toBeLessThanOrEqual(overflow.clientWidth + 1);
      }
    });
  }
});
