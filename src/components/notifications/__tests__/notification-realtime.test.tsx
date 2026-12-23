import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithClient, setAuthenticated } from "@/test/review-test-utils";
import { installNotificationBackend, makeNotification, makeNotifications } from "@/test/notification-test-utils";
import { FakeWebSocket } from "@/test/fake-websocket";
import { useAuthStore } from "@/store/authStore";

// W2 wired up for real: the hook, the bell, the REST client and MSW's notification-service, with a fake WebSocket.

const flags = vi.hoisted(() => ({ realtime: false, e2eOverrides: false }));
vi.mock("@/config/env", async (importOriginal) => {
  const { env } = await importOriginal<typeof import("@/config/env")>();
  return {
    env: {
      ...env,
      get notificationsRealtimeEnabled() {
        return flags.realtime;
      },
      get e2eFlagOverrides() {
        return flags.e2eOverrides;
      },
    },
  };
});
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

import { NotificationBell } from "@/components/notifications/notification-bell";
import { NotificationRealtime } from "@/components/notifications/notification-realtime";
import { E2E_REALTIME_OVERRIDE_KEY, tokenSubject } from "@/hooks/notification/useNotificationRealtime";

const STREAM = "ws://localhost/api/v1/notifications/realtime/stream";

/** An unsigned token for `sub` (the client only reads `sub` to notice a different user). */
function tokenFor(sub: string) {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "HS256" })}.${b64({ sub, exp: 9999999999 })}.sig`;
}

function signIn(sub: string) {
  useAuthStore.setState({ status: "authenticated", accessToken: tokenFor(sub), refreshToken: `refresh-${sub}` });
}

const bell = () => screen.getByRole("button", { name: /^Notifications/ });

function renderApp() {
  return renderWithClient(
    <>
      <NotificationRealtime />
      <NotificationBell />
    </>,
  );
}

async function openSocket() {
  await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0));
  const socket = FakeWebSocket.last;
  act(() => socket.accept());
  return socket;
}

beforeEach(() => {
  flags.realtime = true;
  flags.e2eOverrides = false;
  FakeWebSocket.reset();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  signIn("user-a");
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("NotificationRealtime", () => {
  it("does nothing while the website switch is off (the default): no ticket, no socket, polling as before", async () => {
    flags.realtime = false;
    const backend = installNotificationBackend(makeNotifications(2), { realtime: "on" });
    renderApp();
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 2 unread"));
    await new Promise((r) => setTimeout(r, 300));
    expect(backend.ticketRequests).toBe(0);
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("ignores the test override unless the build allows it", async () => {
    flags.realtime = false;
    window.localStorage.setItem(E2E_REALTIME_OVERRIDE_KEY, "on");
    const backend = installNotificationBackend([], { realtime: "on" });
    const { unmount } = renderApp();
    await new Promise((r) => setTimeout(r, 300));
    expect(backend.ticketRequests).toBe(0);
    unmount();

    flags.e2eOverrides = true;
    renderApp();
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
  });

  it("connects with a ticket from REST, never with the access token", async () => {
    const backend = installNotificationBackend([], { realtime: "on" });
    renderApp();
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    expect(backend.tickets).toEqual(["ticket-1"]);
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=ticket-1`);
    const token = useAuthStore.getState().accessToken!;
    expect(FakeWebSocket.last.url).not.toContain(token);
    expect(FakeWebSocket.last.url).not.toContain(token.split(".")[1]);
  });

  it("refetches from REST on notification.created and never shows what the message carries", async () => {
    const backend = installNotificationBackend(makeNotifications(2), { realtime: "on" });
    const user = userEvent.setup();
    renderApp();
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 2 unread"));
    const socket = await openSocket();

    backend.items.unshift(makeNotification({ id: "n-new", title: "Fresh from REST" }));
    act(() =>
      socket.emit({
        event: "notification.created",
        data: { id: "n-new", title: "Injected socket title", body: "Injected socket body" },
      }),
    );
    // Well inside the 30 s poll: the event caused it.
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 3 unread"), { timeout: 2000 });

    await user.click(bell());
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Fresh from REST");
    expect(document.body.textContent).not.toContain("Injected socket");
  });

  it("does not duplicate anything when an event repeats", async () => {
    const backend = installNotificationBackend(makeNotifications(1), { realtime: "on" });
    const user = userEvent.setup();
    renderApp();
    const socket = await openSocket();
    backend.items.unshift(makeNotification({ id: "n-new", title: "Only once" }));
    for (let i = 0; i < 3; i += 1) act(() => socket.emit({ event: "notification.created", data: { id: "n-new" } }));
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 2 unread"), { timeout: 2000 });

    await user.click(bell());
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findAllByText("Only once")).toHaveLength(1);
    expect(within(dialog).getAllByTestId("notification-item")).toHaveLength(2);
  });

  it.each([
    ["notification.read", { ids: ["n-a"] }],
    ["notification.read_all", { marked_read: 2 }],
  ])("refetches on %s (read in another tab or device)", async (event, data) => {
    const backend = installNotificationBackend(
      [makeNotification({ id: "n-a" }), makeNotification({ id: "n-b" })],
      { realtime: "on" },
    );
    renderApp();
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 2 unread"));
    const socket = await openSocket();
    for (const n of backend.items) if (event === "notification.read_all" || n.id === "n-a") n.is_read = true;
    act(() => socket.emit({ event, data }));
    const expected = event === "notification.read_all" ? "Notifications" : "Notifications, 1 unread";
    await waitFor(() => expect(bell()).toHaveAccessibleName(expected), { timeout: 2000 });
  });

  it("refetches after every reconnection, with a new ticket", async () => {
    const backend = installNotificationBackend(makeNotifications(1), { realtime: "on" });
    renderApp();
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 1 unread"));
    const first = await openSocket();

    backend.items.unshift(makeNotification({ id: "missed" })); // happened while reconnecting
    act(() => first.serverClose(4408));
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2));
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=ticket-2`);
    act(() => FakeWebSocket.last.accept());
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 2 unread"), { timeout: 2000 });
  });

  it("closes the socket on sign-out and opens nothing more", async () => {
    const backend = installNotificationBackend([], { realtime: "on" });
    renderApp();
    const socket = await openSocket();
    act(() => useAuthStore.getState().clear());
    expect(socket.closedWith?.code).toBe(1000);
    await new Promise((r) => setTimeout(r, 1500));
    expect(backend.ticketRequests).toBe(1);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("starts over for a different user: the first user's socket is closed before the next one opens", async () => {
    const backend = installNotificationBackend([], { realtime: "on" });
    renderApp();
    const first = await openSocket();
    act(() => signIn("user-b"));
    expect(first.closedWith?.code).toBe(1000);
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2));
    expect(backend.tickets).toEqual(["ticket-1", "ticket-2"]);
  });

  it("keeps the same socket when only the access token is refreshed", async () => {
    installNotificationBackend([], { realtime: "on" });
    renderApp();
    const socket = await openSocket();
    act(() => useAuthStore.setState({ accessToken: `${tokenFor("user-a")}x` }));
    await new Promise((r) => setTimeout(r, 300));
    expect(socket.closedWith).toBeNull();
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  describe("older or switched-off backend", () => {
    it("on a 404 for the ticket (real-time off, or a backend before R2), stays on polling and does not retry", async () => {
      const backend = installNotificationBackend(makeNotifications(3), { realtime: "off" });
      renderApp();
      await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 3 unread"));
      await waitFor(() => expect(backend.ticketRequests).toBe(1));
      await new Promise((r) => setTimeout(r, 2500));
      expect(backend.ticketRequests).toBe(1);
      expect(FakeWebSocket.instances).toHaveLength(0);
    });

    it("on a 503 (no Redis), keeps polling and tries again later", async () => {
      const backend = installNotificationBackend(makeNotifications(1), { realtime: "unavailable" });
      renderApp();
      await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 1 unread"));
      await waitFor(() => expect(backend.ticketRequests).toBeGreaterThanOrEqual(2), { timeout: 3000 });
      expect(FakeWebSocket.instances).toHaveLength(0);
    });
  });
});

describe("tokenSubject", () => {
  it("reads sub, or nothing", () => {
    expect(tokenSubject(tokenFor("u-1"))).toBe("u-1");
    expect(tokenSubject(null)).toBeNull();
    expect(tokenSubject("not-a-jwt")).toBeNull();
    expect(tokenSubject("a.%%%.c")).toBeNull();
  });
});

it("setAuthenticated (shared helper) still works with the realtime switch off", () => {
  setAuthenticated();
  expect(useAuthStore.getState().status).toBe("authenticated");
});
