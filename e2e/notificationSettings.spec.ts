import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { NotificationsMock, seedNotifications } from "./notificationsMock";

/** Settings → Notifications, and what happens when the backend refuses a read, in a real browser. */

const toggle = (page: Page, name: string) => page.getByRole("switch", { name });

async function openSettings(page: Page) {
  await page.goto("/settings?tab=notifications");
  await expect(toggle(page, "Email")).toBeVisible();
}

test("settings: no push switch, workflow failures always on, a change is saved and survives a reload", async ({ page }) => {
  const mock = new NotificationsMock([]);
  await mock.install(page);
  await openSettings(page);
  await expect(page.getByRole("switch")).toHaveCount(3);
  await expect(page.getByText("Always on")).toBeVisible();

  await toggle(page, "Email").focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(toggle(page, "Email")).toBeFocused();
  expect(mock.preferenceSaves).toEqual([{ optional_channels: { email: false } }]);

  await page.reload();
  await expect(toggle(page, "Email")).not.toBeChecked();
  await expect(toggle(page, "Other in-app notifications")).toBeChecked();
});

test("settings: a failed save is reported, undone, and can be retried", async ({ page }) => {
  const mock = new NotificationsMock([]);
  mock.failPreferenceSaves = true;
  await mock.install(page);
  await openSettings(page);
  await toggle(page, "Email").click();
  await expect(page.getByText("We couldn't save your change. Please try again.")).toBeVisible();
  await expect(toggle(page, "Email")).toBeChecked();

  mock.failPreferenceSaves = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(toggle(page, "Email")).not.toBeChecked();
});

test("a failed read is reported after opening, and the notification stays unread", async ({ page }) => {
  const [first] = seedNotifications(1);
  const mock = new NotificationsMock([{ ...first, action_url: "/settings", category: "security" }]);
  mock.failRead = true;
  await mock.install(page);
  // Settings is already open on another tab: the link still switches to Security.
  await openSettings(page);
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByTestId("notification-item").getByRole("button").click();

  await expect(page).toHaveURL(/\/settings\?tab=security$/);
  await expect(toggle(page, "Email")).toHaveCount(0);
  await expect(page.getByText("We couldn't mark that notification as read. It may still show as unread.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Notifications, 1 unread" })).toBeVisible();
});

test("settings: no sideways scrolling at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await new NotificationsMock([]).install(page);
  await openSettings(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(1);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`@a11y notification settings ${colorScheme}`, () => {
    test.use({ colorScheme });
    test("the panel has no WCAG A/AA axe violations", async ({ page }) => {
      await new NotificationsMock([]).install(page);
      await openSettings(page);
      const result = await new AxeBuilder({ page })
        .include("[data-testid=notification-preferences]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    });
  });
}
