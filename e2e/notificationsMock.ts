import type { Page, Route, WebSocketRoute } from "@playwright/test";

/**
 * TEST INFRASTRUCTURE ONLY. A signed-in owner and an in-memory notification-service (R1 contract: category and
 * unread filters, `metadata.total`, `by_category` on the unread count), answered by `page.route` — nothing leaves
 * the test host. `legacy: true` is a notification-service from before R1: no categories, filters ignored.
 */

const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";
const CATEGORIES = ["activity", "billing", "security", "account"] as const;
type Category = (typeof CATEGORIES)[number];

export type MockNotification = {
  id: string;
  notification_key: string;
  title: string;
  body: string;
  icon_url: string | null;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  category: Category | null;
};

const TITLES: Record<Category, string> = {
  activity: "New 5-star review",
  billing: "Payment received",
  security: "New sign-in",
  account: "Instagram account connected",
};

/** `count` notifications, newest first, cycling through the categories; every third one is read. */
export function seedNotifications(count: number): MockNotification[] {
  const start = Date.UTC(2026, 11, 22, 12, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const category = CATEGORIES[i % CATEGORIES.length];
    const read = i % 3 === 2;
    return {
      id: `n-${String(i + 1).padStart(3, "0")}`,
      notification_key: `${category}_event`,
      title: `${TITLES[category]} #${i + 1}`,
      body: `Details for notification ${i + 1}. Tap to open it.`,
      icon_url: null,
      action_url: "/billing",
      is_read: read,
      read_at: read ? "2026-12-22T00:00:00Z" : null,
      created_at: new Date(start - i * 37 * 60_000).toISOString(),
      category,
    };
  });
}

export type NotificationsMockOptions = {
  legacy?: boolean;
  readDelayMs?: number;
  /**
   * W2. `websiteSwitch`: turn the website's real-time switch on for this page (localStorage override, honoured only by
   * the Playwright build). `realtime`: the backend's answer to `POST /notifications/realtime/ticket` — `"on"` mints
   * tickets, `"off"` (default) answers 404 like a backend with real-time switched off or one from before R2.
   */
  websiteSwitch?: boolean;
  realtime?: "on" | "off";
};

/** One WebSocket the page opened. Every one is answered here (`routeWebSocket`); none reaches the network. */
export type MockSocket = {
  url: string;
  route: WebSocketRoute;
  closed: { code: number | undefined; by: "page" } | null;
  /** Frames the page sent (it should send none). */
  received: string[];
};

export class NotificationsMock {
  items: MockNotification[];
  legacy: boolean;
  readDelayMs: number;
  /** List queries, as `key=value&…` strings in the order sent. */
  listQueries: string[] = [];
  /** `read-start:<id>` / `read-done:<id>` / `read-all`, with the time each happened. */
  events: { what: string; at: number }[] = [];
  /** Requests this mock does not know (answered 404). */
  unmocked: string[] = [];
  /** Settings → Notifications: the stored preferences, every save received, and whether saves fail (500). */
  preferences = { marketing_opt_in: false, optional_channels: { email: true, push: true, in_app: true } };
  preferenceSaves: unknown[] = [];
  failPreferenceSaves = false;
  /** Fail `POST /notifications/{id}/read` with a 500. */
  failRead = false;
  websiteSwitch: boolean;
  realtime: "on" | "off";
  /** Tickets minted, in order, and the Authorization header of every ticket request. */
  tickets: string[] = [];
  ticketAuth: (string | null)[] = [];
  sockets: MockSocket[] = [];

  constructor(items: MockNotification[], options: NotificationsMockOptions = {}) {
    this.items = items;
    this.legacy = options.legacy ?? false;
    this.readDelayMs = options.readDelayMs ?? 0;
    this.websiteSwitch = options.websiteSwitch ?? false;
    this.realtime = options.realtime ?? "off";
  }

  /** The newest socket, once the page opened one. */
  get socket(): MockSocket | undefined {
    return this.sockets.at(-1);
  }

  /** Plays notification-service: a JSON frame to the newest socket. */
  emit(message: object) {
    const socket = this.socket;
    if (!socket) throw new Error("the page has no socket open");
    socket.route.send(JSON.stringify(message));
  }

  ready(heartbeatSeconds = 25) {
    this.emit({ event: "ready", data: { heartbeat_seconds: heartbeatSeconds, max_connection_seconds: 3300 } });
  }

  async install(page: Page) {
    await page.addInitScript(() => {
      localStorage.setItem("sendlo_refresh_token", "e2e-refresh");
      localStorage.setItem("sendlo_remember", "1");
    });
    if (this.websiteSwitch) {
      await page.addInitScript(() => localStorage.setItem("sendlo_e2e_notifications_realtime", "on"));
    }
    // Every WebSocket, whatever its URL, is answered here and never connected to a server.
    await page.routeWebSocket(/.*/, (route) => {
      const socket: MockSocket = { url: route.url(), route, closed: null, received: [] };
      this.sockets.push(socket);
      route.onMessage((message) => socket.received.push(String(message)));
      route.onClose((code) => {
        socket.closed = { code, by: "page" };
      });
    });
    await page.route("**/api/v1/**", (route) => this.handle(route));
  }

  private view(n: MockNotification) {
    if (!this.legacy) return n;
    const { category: _category, ...rest } = n;
    void _category;
    return rest;
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^\/api\/v1/, "");
    const m = req.method();
    const answer = (data: unknown, status = 200, metadata: unknown = null) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ success: status < 400, message: status < 400 ? "Success" : "Failed", data, errors: [], metadata }),
      });

    if (p === "/auth/refresh") return answer({ access_token: FAR_FUTURE_JWT, refresh_token: "e2e-refresh" });
    if (p === "/auth/me")
      return answer({ id: "u-1", name: "Owner One", email: "owner@example.com", email_verified: true, phone_verified: true });
    if (p === "/usage/summary") return answer({ plan: null, limits: {}, usage: {} });

    if (p === "/notifications/unread-count" && m === "GET") {
      const unread = this.items.filter((n) => !n.is_read);
      if (this.legacy) return answer({ unread_count: unread.length });
      const by_category: Record<Category, number> = { activity: 0, billing: 0, security: 0, account: 0 };
      for (const n of unread) if (n.category) by_category[n.category] += 1;
      return answer({ unread_count: unread.length, by_category });
    }
    if (p === "/notifications" && m === "GET") {
      const q = url.searchParams;
      this.listQueries.push([...q.entries()].map(([k, v]) => `${k}=${v}`).join("&"));
      const page = Number(q.get("page") ?? 1);
      const size = Number(q.get("page_size") ?? 25);
      let rows = this.items;
      if (!this.legacy) {
        const cats = q.getAll("category");
        if (cats.length) rows = rows.filter((n) => n.category && cats.includes(n.category));
        if (q.get("unread_only") === "true") rows = rows.filter((n) => !n.is_read);
      }
      const slice = rows.slice((page - 1) * size, page * size).map((n) => this.view(n));
      return answer(slice, 200, { request_id: "e2e", page, page_size: size, total: rows.length });
    }
    if (p === "/notifications/realtime/ticket" && m === "POST") {
      this.ticketAuth.push(req.headers()["authorization"] ?? null);
      if (this.realtime !== "on") return answer(null, 404);
      const ticket = `e2e-ticket-${this.tickets.length + 1}`;
      this.tickets.push(ticket);
      return answer({ ticket, expires_in: 30, stream_path: "/api/v1/notifications/realtime/stream", heartbeat_seconds: 25 });
    }
    if (p === "/notifications/preferences") {
      if (m === "PATCH") {
        const input = req.postDataJSON() as { marketing_opt_in?: boolean; optional_channels?: Record<string, boolean> };
        this.preferenceSaves.push(input);
        if (this.failPreferenceSaves) return answer(null, 500);
        this.preferences = {
          marketing_opt_in: input.marketing_opt_in ?? this.preferences.marketing_opt_in,
          optional_channels: { ...this.preferences.optional_channels, ...input.optional_channels },
        };
      }
      return answer(this.preferences);
    }
    if (p === "/notifications/read-all" && m === "POST") {
      this.events.push({ what: "read-all", at: Date.now() });
      let marked = 0;
      for (const n of this.items)
        if (!n.is_read) {
          n.is_read = true;
          n.read_at = "2026-12-23T00:00:00Z";
          marked += 1;
        }
      return answer({ marked_read: marked });
    }
    const read = p.match(/^\/notifications\/([^/]+)\/read$/);
    if (read && m === "POST") {
      const id = decodeURIComponent(read[1]);
      this.events.push({ what: `read-start:${id}`, at: Date.now() });
      if (this.readDelayMs) await new Promise((r) => setTimeout(r, this.readDelayMs));
      const n = this.items.find((x) => x.id === id);
      if (!n) return answer(null, 404);
      if (this.failRead) return answer(null, 500);
      n.is_read = true;
      n.read_at = "2026-12-23T00:00:00Z";
      this.events.push({ what: `read-done:${id}`, at: Date.now() });
      return answer(this.view(n));
    }

    this.unmocked.push(`${m} ${p}`);
    return answer(null, 404);
  }
}
