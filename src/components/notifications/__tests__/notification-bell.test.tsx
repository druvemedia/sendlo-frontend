import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { renderWithClient, setAuthenticated } from "@/test/review-test-utils";
import {
  NOTIF_BASE,
  installNotificationBackend,
  listQueries,
  makeNotification,
  makeNotifications,
} from "@/test/notification-test-utils";

// The real Base UI popover can't open in jsdom (it needs layout); Playwright covers the real one.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

const nav = vi.hoisted(() => ({ pushed: [] as string[], events: null as string[] | null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: (url: string) => {
      nav.pushed.push(url);
      nav.events?.push(`navigate:${url}`);
    },
    replace: () => {},
    refresh: () => {},
  }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

import { NotificationBell } from "@/components/notifications/notification-bell";
import { useStoreSession } from "@/hooks/auth/useStoreSession";

beforeEach(() => {
  toastError.mockClear();
  setAuthenticated();
  nav.pushed = [];
  nav.events = null;
});

const bell = () => screen.getByRole("button", { name: /^Notifications/ });

async function openBell(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await waitFor(() => bell()));
  return screen.findByRole("dialog");
}

describe("NotificationBell", () => {
  it("polls only the unread count until it is opened, then fetches the latest 10", async () => {
    const backend = installNotificationBackend(makeNotifications(14));
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);

    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 14 unread"));
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("14");
    expect(screen.getByTestId("notification-announcer")).toHaveTextContent("14 unread notifications");
    expect(backend.listRequests).toHaveLength(0);

    const dialog = await openBell(user);
    const list = await within(dialog).findByRole("list", { name: "Latest notifications" });
    expect(within(list).getAllByTestId("notification-item")).toHaveLength(10);
    // The dropdown asks for exactly one unfiltered page of 10.
    expect(listQueries(backend)).toEqual(["page=1&page_size=10"]);
    expect(within(dialog).getByRole("link", { name: "View all notifications" })).toHaveAttribute("href", "/notifications");
  });

  it("shows each category's icon, and a bell for a notification without a known category", async () => {
    installNotificationBackend([
      makeNotification({ title: "New review", category: "activity" }),
      makeNotification({ title: "Payment failed", category: "billing" }),
      makeNotification({ title: "New sign-in", category: "security" }),
      makeNotification({ title: "Instagram disconnected", category: "account" }),
      makeNotification({ title: "Old template", category: null }),
    ]);
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);
    await within(dialog).findByText("New review");

    const iconOf = (title: string) => {
      const row = within(dialog).getByText(title).closest("li")!;
      return row.querySelector("svg")!.getAttribute("class");
    };
    expect(iconOf("New review")).toContain("lucide-sparkles");
    expect(iconOf("Payment failed")).toContain("lucide-credit-card");
    expect(iconOf("New sign-in")).toContain("lucide-shield-check");
    expect(iconOf("Instagram disconnected")).toContain("lucide-user-cog");
    expect(iconOf("Old template")).toContain("lucide-bell");
    // Unread is never colour alone: screen readers hear it too.
    expect(within(dialog).getAllByText("Unread:", { exact: false }).length).toBe(5);
  });

  it("marks a notification read and only then navigates inside the app", async () => {
    const target = makeNotification({ title: "New review", action_url: "/reviews?id=r1" });
    const backend = installNotificationBackend([target], { readDelayMs: 80 });
    nav.events = backend.events;
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);

    await user.click(await within(dialog).findByRole("button", { name: /New review/ }));

    await waitFor(() => expect(nav.pushed).toEqual(["/reviews?id=r1"]));
    expect(backend.events).toEqual([`read-start:${target.id}`, `read-done:${target.id}`, "navigate:/reviews?id=r1"]);
    // The dropdown closes, and the count is refreshed.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications"));
  });

  it("still navigates when marking read fails", async () => {
    const target = makeNotification({ title: "New review", action_url: "/reviews" });
    const backend = installNotificationBackend([target], { failRead: true });
    nav.events = backend.events;
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);

    await user.click(await within(dialog).findByRole("button", { name: /New review/ }));
    await waitFor(() => expect(nav.pushed).toEqual(["/reviews"]));
    expect(backend.events).toEqual([`read-start:${target.id}`, `read-failed:${target.id}`, "navigate:/reviews"]);
    // Said, not silent, and still counted as unread.
    expect(toastError).toHaveBeenCalledWith("We couldn't mark that notification as read. It may still show as unread.");
    expect(bell()).toHaveAccessibleName("Notifications, 1 unread");
  });

  it("follows the backend when a read was stored but its answer was lost", async () => {
    installNotificationBackend([makeNotification({ title: "New review" })], { loseReadAnswer: true });
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);
    await user.click(await within(dialog).findByRole("button", { name: /New review/ }));
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications"));
  });

  it("says when marking all as read failed, and keeps them unread", async () => {
    const backend = installNotificationBackend(makeNotifications(3), { failReadAll: true });
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);
    await within(dialog).findAllByTestId("notification-item");
    await user.click(within(dialog).getByRole("button", { name: "Mark all read" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("We couldn't mark your notifications as read.");
    expect(bell()).toHaveAccessibleName("Notifications, 3 unread");

    backend.failReadAll = false;
    await user.click(within(dialog).getByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications"));
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  it("does not present an unavailable count as nothing unread", async () => {
    installNotificationBackend(makeNotifications(3), { failCount: true });
    renderWithClient(<NotificationBell />);
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, unread count unavailable"));
    expect(screen.getByTestId("notification-announcer")).toBeEmptyDOMElement();
  });

  it("shows nothing of the previous account after another one signs in", async () => {
    installNotificationBackend([makeNotification({ title: "First user's row" })]);
    const user = userEvent.setup();
    function SignInAsSecond() {
      const store = useStoreSession();
      return (
        <button type="button" onClick={() => store({ access_token: "a.b.c", refresh_token: "second" } as never)}>
          switch
        </button>
      );
    }
    const Page = ({ bellShown }: { bellShown: boolean }) => (
      <>
        <SignInAsSecond />
        {bellShown && <NotificationBell />}
      </>
    );
    const view = renderWithClient(<Page bellShown />);
    const dialog = await openBell(user);
    await within(dialog).findByText("First user's row");

    // Signing in happens on the sign-in screen, where the bell is not mounted.
    view.rerender(<Page bellShown={false} />);
    await user.click(screen.getByRole("button", { name: "switch" }));
    setAuthenticated();
    installNotificationBackend([]);
    view.rerender(<Page bellShown />);
    expect(screen.queryByTestId("notification-badge")).toBeNull();
    await openBell(user);
    expect(screen.queryByText("First user's row")).toBeNull();
    expect(await screen.findByText(/let you know when something needs your attention/)).toBeInTheDocument();
  });

  it("does not call the read endpoint again for a read notification", async () => {
    const target = makeNotification({ title: "Old news", is_read: true, action_url: "/billing" });
    const backend = installNotificationBackend([target]);
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);

    await user.click(await within(dialog).findByRole("button", { name: /Old news/ }));
    await waitFor(() => expect(nav.pushed).toEqual(["/billing"]));
    expect(backend.events).toEqual([]);
  });

  it.each([["//evil.example/x"], ["https://evil.example/"], ["javascript:alert(1)"], [null]])(
    "marks read but does not navigate to %j",
    async (actionUrl) => {
      const target = makeNotification({ title: "Odd link", action_url: actionUrl });
      const backend = installNotificationBackend([target]);
      const user = userEvent.setup();
      renderWithClient(<NotificationBell />);
      const dialog = await openBell(user);

      await user.click(await within(dialog).findByRole("button", { name: /Odd link/ }));
      await waitFor(() => expect(backend.events).toContain(`read-done:${target.id}`));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(nav.pushed).toEqual([]);
    },
  );

  it("marks all as read", async () => {
    const backend = installNotificationBackend(makeNotifications(3));
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);
    await within(dialog).findAllByTestId("notification-item");

    await user.click(within(dialog).getByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(backend.readAllCalls).toBe(1));
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications"));
    expect(screen.queryByTestId("notification-badge")).toBeNull();
    await waitFor(() =>
      within(dialog)
        .getAllByTestId("notification-item")
        .forEach((row) => expect(row).toHaveAttribute("data-read", "true")),
    );
    expect(within(dialog).queryByRole("button", { name: "Mark all read" })).toBeNull();
  });

  it("shows an empty state", async () => {
    installNotificationBackend([]);
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    await waitFor(() => expect(screen.getByTestId("notification-announcer")).toHaveTextContent("No unread notifications"));
    expect(screen.queryByTestId("notification-badge")).toBeNull();
    const dialog = await openBell(user);
    expect(await within(dialog).findByText(/let you know when something needs your attention/)).toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    const backend = installNotificationBackend(makeNotifications(2), { failList: true });
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    const dialog = await openBell(user);

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load your notifications.");
    backend.failList = false;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await within(dialog).findAllByTestId("notification-item")).toHaveLength(2);
  });

  it("caps the badge at 99+", async () => {
    installNotificationBackend(makeNotifications(120));
    renderWithClient(<NotificationBell />);
    await waitFor(() => expect(screen.getByTestId("notification-badge")).toHaveTextContent("99+"));
    expect(bell()).toHaveAccessibleName("Notifications, 120 unread");
  });

  it("tolerates an older backend: no categories, and an unexpected unread-count shape", async () => {
    const backend = installNotificationBackend([makeNotification({ title: "Legacy row" })], { legacy: true });
    // The shape the existing e2e mocks send (`{count}`), on top of the fake backend's own count handler.
    server.use(
      http.get(`${NOTIF_BASE}/notifications/unread-count`, () =>
        HttpResponse.json({ success: true, message: "ok", data: { count: 0 }, errors: [], metadata: null }),
      ),
    );
    const user = userEvent.setup();
    renderWithClient(<NotificationBell />);
    await waitFor(() => expect(screen.getByTestId("notification-announcer")).toHaveTextContent("No unread notifications"));
    expect(screen.queryByTestId("notification-badge")).toBeNull();

    const dialog = await openBell(user);
    const row = (await within(dialog).findByText("Legacy row")).closest("li")!;
    expect(row.querySelector("svg")!.getAttribute("class")).toContain("lucide-bell");
    expect(listQueries(backend)).toEqual(["page=1&page_size=10"]);
  });
});
