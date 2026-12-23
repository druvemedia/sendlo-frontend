import { expect, test, type Page } from "@playwright/test";
import { NotificationsMock, seedNotifications } from "./notificationsMock";

/**
 * W2: the notification real-time client in a real browser. notification-service (REST and the WebSocket) is the
 * in-memory mock; every socket the page opens is answered by Playwright and never reaches a network.
 */

const bell = (page: Page) => page.getByRole("button", { name: /^Notifications(, \d+ unread)?$/ });
const inboxRows = (page: Page) => page.getByRole("list", { name: "Notifications", exact: true }).getByTestId("notification-item");
/** Well under the 30 s unread-count poll: whatever changes within this came from the socket's signal. */
const SOON = { timeout: 5_000 };

async function openInbox(page: Page) {
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
}

async function connected(page: Page, mock: NotificationsMock, count = 1) {
  await expect.poll(() => mock.sockets.length, SOON).toBe(count);
  mock.ready();
}

test("switched off (the default): no ticket is asked for and no socket is opened", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(4), { realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 3 unread");
  await page.waitForTimeout(1_500);
  expect(mock.ticketAuth).toEqual([]);
  expect(mock.sockets).toEqual([]);
});

test("connects with a ticket only; a new notification shows from REST, nothing from the message", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(4), { websiteSwitch: true, realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 3 unread");
  await connected(page, mock);

  // The ticket came from REST with the Bearer token; the socket URL has the ticket and nothing else.
  expect(mock.ticketAuth).toEqual([expect.stringMatching(/^Bearer ey/)]);
  const url = new URL(mock.socket!.url);
  expect(url.pathname).toBe("/api/v1/notifications/realtime/stream");
  expect([...url.searchParams.keys()]).toEqual(["ticket"]);
  expect(url.searchParams.get("ticket")).toBe("e2e-ticket-1");
  expect(mock.socket!.url).not.toMatch(/eyJ|bearer|refresh/i);

  mock.items.unshift({ ...seedNotifications(1)[0], id: "n-new", title: "Arrived over REST", created_at: new Date().toISOString() });
  mock.emit({ event: "notification.created", data: { id: "n-new", title: "Injected socket title", body: "Injected body" } });
  await expect(bell(page)).toHaveAccessibleName("Notifications, 4 unread", SOON);
  await expect(inboxRows(page).first()).toContainText("Arrived over REST", SOON);
  await expect(page.getByText("Injected", { exact: false })).toHaveCount(0);
  expect(mock.socket!.received).toEqual([]); // the page never writes to the socket
});

test("a repeated event duplicates nothing", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(2), { websiteSwitch: true, realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await connected(page, mock);
  mock.items.unshift({ ...seedNotifications(1)[0], id: "n-once", title: "Only once", created_at: new Date().toISOString() });
  for (let i = 0; i < 3; i += 1) mock.emit({ event: "notification.created", data: { id: "n-once" } });
  await expect(inboxRows(page)).toHaveCount(3, SOON);
  await expect(page.getByText("Only once")).toHaveCount(1);
});

test("read elsewhere: read and read-all events refresh the badge and the inbox", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(4), { websiteSwitch: true, realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 3 unread");
  await connected(page, mock);

  mock.items[0].is_read = true;
  mock.emit({ event: "notification.read", data: { ids: [mock.items[0].id] } });
  await expect(bell(page)).toHaveAccessibleName("Notifications, 2 unread", SOON);

  for (const n of mock.items) n.is_read = true;
  mock.emit({ event: "notification.read_all", data: { marked_read: 2 } });
  await expect(bell(page)).toHaveAccessibleName("Notifications", SOON);
  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
});

test("reconnects with a new ticket after the server ends or drops the connection, and refetches each time", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(1), { websiteSwitch: true, realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");
  await connected(page, mock);

  // Planned end of a connection (4408): straight back, with a new ticket; what happened meanwhile is fetched.
  mock.items.unshift({ ...seedNotifications(1)[0], id: "n-gap-1", title: "While reconnecting", created_at: new Date().toISOString() });
  await mock.socket!.route.close({ code: 4408, reason: "lifetime" });
  await connected(page, mock, 2);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 2 unread", SOON);

  // The server lost Redis (1011): back after a short, jittered backoff.
  mock.items.unshift({ ...seedNotifications(1)[0], id: "n-gap-2", title: "After a drop", created_at: new Date().toISOString() });
  await mock.socket!.route.close({ code: 1011, reason: "redis" });
  await connected(page, mock, 3);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 3 unread", SOON);
  expect(mock.tickets).toEqual(["e2e-ticket-1", "e2e-ticket-2", "e2e-ticket-3"]);
  expect(mock.sockets.map((s) => new URL(s.url).searchParams.get("ticket"))).toEqual(mock.tickets);
});

test("going offline closes the socket; coming back online reconnects at once", async ({ page, context }) => {
  const mock = new NotificationsMock(seedNotifications(1), { websiteSwitch: true, realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await connected(page, mock);

  await context.setOffline(true);
  await expect.poll(() => mock.sockets[0].closed?.code, SOON).toBe(1000);
  await page.waitForTimeout(1_500);
  expect(mock.sockets).toHaveLength(1);

  await context.setOffline(false);
  await connected(page, mock, 2);
  expect(mock.tickets).toHaveLength(2);
});

test("signing out closes the socket and opens nothing more", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(1), { websiteSwitch: true, realtime: "on" });
  await mock.install(page);
  await openInbox(page);
  await connected(page, mock);

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => mock.sockets[0].closed?.code, SOON).toBe(1000);
  await page.waitForTimeout(2_000);
  expect(mock.tickets).toHaveLength(1);
  expect(mock.sockets).toHaveLength(1);
});

test("an older or switched-off backend (ticket 404): no socket, no retries, the inbox works as before", async ({ page }) => {
  const mock = new NotificationsMock(seedNotifications(5), { websiteSwitch: true, realtime: "off" });
  await mock.install(page);
  await openInbox(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 4 unread");
  await expect(inboxRows(page)).toHaveCount(5);
  await expect.poll(() => mock.ticketAuth.length, SOON).toBe(1);
  await page.waitForTimeout(3_000);
  expect(mock.ticketAuth).toHaveLength(1);
  expect(mock.sockets).toEqual([]);
  expect(mock.unmocked.filter((u) => u.includes("/notifications"))).toEqual([]);
});
