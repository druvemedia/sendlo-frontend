import { test } from "@playwright/test";

/**
 * Not a pass/fail test — captures the current public screens in light + dark for
 * the phase report. The authenticated `/reviews` workspace placeholder needs a
 * creator session and is screenshotted from FRONTEND-3 onward. Run with
 * `npm run test:screens`.
 */
const SCREENS: Array<{ name: string; path: string }> = [
  { name: "login", path: "/login" },
];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`@screens ${colorScheme}`, () => {
    test.use({ colorScheme });
    for (const screen of SCREENS) {
      test(`${screen.name} — ${colorScheme}`, async ({ page }, testInfo) => {
        await page.goto(screen.path);
        await page.waitForLoadState("networkidle");
        await page.screenshot({
          path: testInfo.outputPath(
            `${screen.name}-${colorScheme}-${testInfo.project.name}.png`,
          ),
          fullPage: true,
        });
      });
    }
  });
}
