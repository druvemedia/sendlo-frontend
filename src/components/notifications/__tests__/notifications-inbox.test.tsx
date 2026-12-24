import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithClient, setAuthenticated } from "@/test/review-test-utils";
import {
  installNotificationBackend,
  listQueries,
  makeNotification,
  makeNotifications,
} from "@/test/notification-test-utils";

/** A router whose `replace` really changes the URL the hooks read, and re-renders them. */
const nav = vi.hoisted(() => {
  let search = "";
  const listeners = new Set<() => void>();
  const replaced: string[] = [];
  const pushed: string[] = [];
  const router = {
    push: (url: string) => pushed.push(url),
    refresh: () => {},
    replace: (url: string) => {
      replaced.push(url);
      search = new URL(url, "http://x").search.slice(1);
      listeners.forEach((l) => l());
    },
  };
  return {
    router,
    replaced,
    pushed,
    get: () => search,
    set: (next: string) => {
      search = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
});
vi.mock("next/navigation", async () => {
  const React = await import("react");
  return {
    useRouter: () => nav.router,
    usePathname: () => "/notifications",
    useSearchParams: () => {
      const s = React.useSyncExternalStore(nav.subscribe, nav.get, nav.get);
      return React.useMemo(() => new URLSearchParams(s), [s]);
    },
  };
});

import { NotificationsInbox } from "@/components/notifications/notifications-inbox";

beforeEach(() => {
  setAuthenticated();
  nav.set("");
  nav.replaced.length = 0;
  nav.pushed.length = 0;
});

const listRegion = () => screen.getByRole("region", { name: "Notification list" });
const rows = () => within(listRegion()).queryAllByTestId("notification-item");

/** 45 notifications cycling through the four categories; every third one read (30 unread). */
function mixedInbox() {
  return makeNotifications(45).map((n, i) => (i % 3 === 2 ? { ...n, is_read: true, read_at: "2026-12-20T00:00:00Z" } : n));
}

describe("NotificationsInbox", () => {
  it("loads page 1 of 20, unfiltered, with the All / Unread tabs and the category filters", async () => {
    const backend = installNotificationBackend(mixedInbox());
    renderWithClient(<NotificationsInbox />);

    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(listQueries(backend)).toEqual(["page=1&page_size=20"]);
    expect(screen.getByRole("heading", { level: 1, name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByTestId("inbox-unread-summary")).toHaveTextContent("30 unread");

    const show = screen.getByRole("group", { name: "Show" });
    expect(within(show).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(within(show).getByRole("button", { name: "Unread" })).toHaveAttribute("aria-pressed", "false");

    const cats = screen.getByRole("group", { name: "Category" });
    expect(within(cats).getByRole("button", { name: "All categories" })).toHaveAttribute("aria-pressed", "true");
    // Each group shows its unread count from the backend's by_category.
    for (const label of ["Activity", "Billing", "Security", "Account"]) {
      expect(within(cats).getByRole("button", { name: new RegExp(`^${label}`) })).toHaveAttribute("aria-pressed", "false");
    }
    expect(within(cats).getByRole("button", { name: /^Billing \d+ unread$/ })).toBeInTheDocument();

    const pager = screen.getByRole("navigation", { name: "Notification pages" });
    expect(pager).toHaveTextContent("Page 1 of 3 · 45 notifications");
    expect(within(pager).getByRole("link", { name: /Next/ })).toHaveAttribute("href", "/notifications?page=2");
  });

  it("reads tab, category and page from the URL and sends them to the backend", async () => {
    const backend = installNotificationBackend(mixedInbox());
    nav.set("tab=unread&category=billing&page=1");
    renderWithClient(<NotificationsInbox />);

    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(listQueries(backend)).toEqual(["category=billing&page=1&page_size=20&unread_only=true"]);
    rows().forEach((r) => expect(r).toHaveAttribute("data-read", "false"));
    expect(within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name: "Unread" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name: /^Billing/ }),
    ).toHaveAttribute("aria-pressed", "true");
    // Fewer than 20 unread billing notifications: one page, no pager.
    expect(screen.queryByRole("navigation", { name: "Notification pages" })).toBeNull();
  });

  it("keeps filter changes in the URL and starts each new filter on page 1", async () => {
    installNotificationBackend(mixedInbox());
    nav.set("page=2");
    const user = userEvent.setup();
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows()).toHaveLength(20));

    await user.click(within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name: "Unread" }));
    expect(nav.replaced.at(-1)).toBe("/notifications?tab=unread");

    await user.click(within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name: /^Security/ }));
    expect(nav.replaced.at(-1)).toBe("/notifications?tab=unread&category=security");

    await user.click(within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name: "All categories" }));
    expect(nav.replaced.at(-1)).toBe("/notifications?tab=unread");

    await user.click(within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name: "All" }));
    expect(nav.replaced.at(-1)).toBe("/notifications");
  });

  it("ignores invalid URL values", async () => {
    const backend = installNotificationBackend(mixedInbox());
    nav.set("tab=bogus&category=marketing&page=-3");
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(listQueries(backend)).toEqual(["page=1&page_size=20"]);
  });

  it("pages from the backend total", async () => {
    const backend = installNotificationBackend(mixedInbox());
    nav.set("page=3");
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(listQueries(backend)).toEqual(["page=3&page_size=20"]);
    const pager = screen.getByRole("navigation", { name: "Notification pages" });
    expect(pager).toHaveTextContent("Page 3 of 3 · 45 notifications");
    expect(within(pager).getByRole("link", { name: /Previous/ })).toHaveAttribute("href", "/notifications?page=2");
    expect(within(pager).queryByRole("link", { name: /Next/ })).toBeNull();
  });

  it("moves to the last page when the requested page is past the end", async () => {
    installNotificationBackend(mixedInbox());
    nav.set("page=9");
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(nav.replaced).toContain("/notifications?page=3"));
    await waitFor(() => expect(rows()).toHaveLength(5));
  });

  it("marks one notification read without opening it", async () => {
    const target = makeNotification({ title: "Payment failed", category: "billing" });
    const backend = installNotificationBackend([target, makeNotification({ title: "Other" })]);
    const user = userEvent.setup();
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows()).toHaveLength(2));

    await user.click(screen.getByRole("button", { name: 'Mark "Payment failed" as read' }));
    await waitFor(() => expect(backend.events).toEqual([`read-start:${target.id}`, `read-done:${target.id}`]));
    const row = screen.getByText("Payment failed").closest("li")!;
    await waitFor(() => expect(row).toHaveAttribute("data-read", "true"));
    expect(screen.queryByRole("button", { name: 'Mark "Payment failed" as read' })).toBeNull();
    await waitFor(() => expect(screen.getByTestId("inbox-unread-summary")).toHaveTextContent("1 unread"));
    expect(nav.pushed).toEqual([]);
  });

  it("opens a notification: marks it read, then navigates", async () => {
    const target = makeNotification({ title: "New review", action_url: "/reviews" });
    const backend = installNotificationBackend([target], { readDelayMs: 50 });
    const user = userEvent.setup();
    renderWithClient(<NotificationsInbox />);
    await user.click(await screen.findByRole("button", { name: /^Unread: New review/ }));
    await waitFor(() => expect(nav.pushed).toEqual(["/reviews"]));
    expect(backend.events).toEqual([`read-start:${target.id}`, `read-done:${target.id}`]);
  });

  it("marks all as read, and disables the button when nothing is unread", async () => {
    const backend = installNotificationBackend(makeNotifications(3));
    const user = userEvent.setup();
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows()).toHaveLength(3));

    const button = screen.getByRole("button", { name: "Mark all as read" });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    await waitFor(() => expect(backend.readAllCalls).toBe(1));
    await waitFor(() => rows().forEach((r) => expect(r).toHaveAttribute("data-read", "true")));
    await waitFor(() => expect(screen.getByTestId("inbox-unread-summary")).toHaveTextContent("No unread notifications"));
    expect(screen.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  });

  it("shows an empty state that names the filter", async () => {
    installNotificationBackend([makeNotification({ category: "activity", is_read: true })]);
    nav.set("tab=unread&category=security");
    renderWithClient(<NotificationsInbox />);
    expect(await screen.findByTestId("inbox-empty")).toHaveTextContent("No unread security notifications.");
    act(() => nav.set("category=billing"));
    await waitFor(() => expect(screen.getByTestId("inbox-empty")).toHaveTextContent("No billing notifications yet."));
  });

  it("shows an error with a retry", async () => {
    const backend = installNotificationBackend(makeNotifications(2), { failList: true });
    const user = userEvent.setup();
    renderWithClient(<NotificationsInbox />);
    expect(await screen.findByText("We couldn't load your notifications.")).toBeInTheDocument();
    backend.failList = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(rows()).toHaveLength(2));
  });

  it("reports a failed read and a failed mark-all, and keeps the rows unread", async () => {
    installNotificationBackend([makeNotification({ title: "Payment failed" })], { failRead: true, failReadAll: true });
    const user = userEvent.setup();
    renderWithClient(<NotificationsInbox />);
    await user.click(await screen.findByRole("button", { name: 'Mark "Payment failed" as read' }));
    expect(await screen.findByText(/couldn't mark that notification as read/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(await screen.findByText(/couldn't mark your notifications as read/)).toBeInTheDocument();
    expect(rows()[0]).toHaveAttribute("data-read", "false");
    expect(screen.getByTestId("inbox-unread-summary")).toHaveTextContent("1 unread");
  });

  it("keeps the filters of the address when the unread count cannot be loaded", async () => {
    const backend = installNotificationBackend(mixedInbox(), { failCount: true });
    nav.set("tab=unread&category=billing");
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(listQueries(backend)).toEqual(["category=billing&page=1&page_size=20&unread_only=true"]);
    expect(screen.getByTestId("inbox-unread-summary")).toHaveTextContent("Unread count unavailable");
    expect(screen.getByRole("button", { name: "Mark all as read" })).toBeEnabled();
  });

  it("with an older backend: hides the filters and ignores them in the URL", async () => {
    const backend = installNotificationBackend(makeNotifications(3), { legacy: true });
    nav.set("tab=unread&category=billing");
    renderWithClient(<NotificationsInbox />);
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(screen.queryByRole("group", { name: "Show" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Category" })).toBeNull();
    expect(listQueries(backend)).toEqual(["page=1&page_size=20"]);
    expect(screen.getByTestId("inbox-unread-summary")).toHaveTextContent("3 unread");
    // No category label on the rows either.
    expect(screen.queryByText(/Activity ·|Billing ·/)).toBeNull();
  });
});
