import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { NotificationsMock, seedNotifications } from "./notificationsMock";

/** W1: the topbar bell and the `/notifications` inbox in a real browser, against an in-memory notification-service. */

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const bell = (page: Page) => page.getByRole("button", { name: /^Notifications(, \d+ unread)?$/ });
const dropdown = (page: Page) =>
  page.getByRole("dialog").filter({ has: page.getByRole("link", { name: "View all notifications" }) });
const inboxRows = (page: Page) => page.getByRole("list", { name: "Notifications", exact: true }).getByTestId("notification-item");

async function openInbox(page: Page, path = "/notifications") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Notification list" }).getByRole("status")).toHaveCount(0);
}

test("bell: the dropdown loads only when opened, shows the latest 10, and opens one after marking it read", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(14), { readDelayMs: 700 });
  await mock.install(page);
  await openInbox(page);

  await expect(bell(page)).toHaveAccessibleName("Notifications, 10 unread");
  await expect(page.getByTestId("notification-badge")).toHaveText("10");
  // The inbox fetched its page of 20; the dropdown has fetched nothing yet.
  expect(mock.listQueries.filter((q) => q.includes("page_size=10"))).toEqual([]);

  await bell(page).click();
  const menu = dropdown(page);
  await expect(menu.getByRole("list", { name: "Latest notifications" }).getByTestId("notification-item")).toHaveCount(10);
  expect(mock.listQueries.filter((q) => q.includes("page_size=10"))).toEqual(["page=1&page_size=10"]);

  // Open the first one: the read request must finish before the app navigates (client-side, no page reload).
  await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
  let navigatedAt = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame() && new URL(frame.url()).pathname === "/billing" && !navigatedAt) navigatedAt = Date.now();
  });
  await menu.getByRole("button", { name: /New 5-star review #1\b/ }).click();
  await expect.poll(() => mock.events.map((e) => e.what)).toContain("read-start:n-001");
  await expect(page).toHaveURL(/\/notifications$/); // still waiting for the read to finish
  await expect(page).toHaveURL(/\/billing$/);
  const done = mock.events.find((e) => e.what === "read-done:n-001");
  expect(done, "read finished").toBeTruthy();
  expect(navigatedAt).toBeGreaterThanOrEqual(done!.at);
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 9 unread");
  expect(mock.unmocked.filter((u) => u.includes("/notifications"))).toEqual([]);
});

test("bell: keyboard, mark all read, and the link to the inbox", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(5));
  await mock.install(page);
  await page.goto("/notifications");
  await expect(bell(page)).toHaveAccessibleName("Notifications, 4 unread");

  await bell(page).focus();
  await page.keyboard.press("Enter");
  await expect(dropdown(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dropdown(page)).toBeHidden();
  await expect(bell(page)).toBeFocused();

  await bell(page).click();
  await dropdown(page).getByRole("button", { name: "Mark all read" }).click();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
  expect(mock.events.map((e) => e.what)).toEqual(["read-all"]);

  await dropdown(page).getByRole("link", { name: "View all notifications" }).click();
  await expect(dropdown(page)).toBeHidden();
  await expect(page).toHaveURL(/\/notifications$/);
});

test("inbox: tabs and categories live in the address, pages follow the backend total, mark read", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(45));
  await mock.install(page);
  await openInbox(page);

  await expect(inboxRows(page)).toHaveCount(20);
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("30 unread");
  const pager = page.getByRole("navigation", { name: "Notification pages" });
  await expect(pager).toContainText("Page 1 of 3 · 45 notifications");

  await pager.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL(/\/notifications\?page=2$/);
  await expect(pager).toContainText("Page 2 of 3");
  await expect(inboxRows(page).first()).toContainText("#21");

  // A new filter starts at page 1.
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Unread" }).click();
  await expect(page).toHaveURL(/\/notifications\?tab=unread$/);
  await page.getByRole("group", { name: "Category" }).getByRole("button", { name: /^Billing/ }).click();
  await expect(page).toHaveURL(/\/notifications\?tab=unread&category=billing$/);
  await expect(inboxRows(page)).toHaveCount(7);
  expect(mock.listQueries.at(-1)).toBe("page=1&page_size=20&category=billing&unread_only=true");

  // The address alone restores the view.
  await page.reload();
  await expect(page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Unread" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Category" }).getByRole("button", { name: /^Billing/ })).toHaveAttribute("aria-pressed", "true");
  await expect(inboxRows(page)).toHaveCount(7);

  // Mark one read (it leaves the unread list), then the rest.
  const first = inboxRows(page).first();
  const title = (await first.locator("button").first().innerText()).split("\n").find((l) => l.includes("#"))!.replace("Unread: ", "");
  await first.getByRole("button", { name: /^Mark ".*" as read$/ }).click();
  await expect(inboxRows(page)).toHaveCount(6);
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("29 unread");

  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByTestId("inbox-empty")).toContainText("No unread billing notifications.");
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("No unread notifications");
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
});

test("inbox: with a notification-service from before R1, the filters are hidden and ignored", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(6), { legacy: true });
  await mock.install(page);
  await openInbox(page, "/notifications?tab=unread&category=billing");

  await expect(inboxRows(page)).toHaveCount(6);
  await expect(page.getByRole("group", { name: "Show" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Category" })).toHaveCount(0);
  expect(mock.listQueries.filter((q) => q.includes("page_size=20"))).toEqual(["page=1&page_size=20"]);
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("4 unread");
});

test("inbox: an empty inbox", async ({ page }) => {
  const mock = new NotificationsMock([]);
  await mock.install(page);
  await openInbox(page);
  await expect(page.getByTestId("inbox-empty")).toContainText("No notifications yet.");
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
});

for (const width of [320, 360, 375, 390, 412, 768]) {
  test(`no sideways scrolling at ${width}px (inbox and open dropdown)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const mock = new NotificationsMock(seedNotifications(45));
    await mock.install(page);
    await openInbox(page, "/notifications?page=2");
    await expect(inboxRows(page)).toHaveCount(20);
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(1);

    await bell(page).click();
    const menu = dropdown(page);
    await expect(menu.getByTestId("notification-item")).toHaveCount(10);
    const box = await menu.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(await overflow()).toBeLessThanOrEqual(1);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`@a11y notifications ${colorScheme}`, () => {
    test.use({ colorScheme });

    test("inbox has no WCAG A/AA axe violations", async ({ page }) => {
      const mock = new NotificationsMock(seedNotifications(45));
      await mock.install(page);
      await openInbox(page, "/notifications?page=2");
      await expect(inboxRows(page)).toHaveCount(20);
      const { violations } = await new AxeBuilder({ page }).include("main").withTags(WCAG_TAGS).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`)).toEqual([]);
    });

    test("open dropdown has no WCAG A/AA axe violations", async ({ page }) => {
      const mock = new NotificationsMock(seedNotifications(14));
      await mock.install(page);
      await openInbox(page);
      await bell(page).click();
      await expect(dropdown(page).getByTestId("notification-item")).toHaveCount(10);
      const { violations } = await new AxeBuilder({ page })
        .include('[data-slot="popover-content"]')
        .withTags(WCAG_TAGS)
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`)).toEqual([]);
    });
  });
}
