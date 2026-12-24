import { http, HttpResponse, delay } from "msw";
import { server } from "../../test/msw/server";
import type { InAppNotification, NotificationCategory } from "@/types/notification";

/** notification-service base for MSW handlers — matches vitest.config.ts `NEXT_PUBLIC_NOTIFICATION_API_URL`. */
export const NOTIF_BASE = "http://localhost/api/v1";

let seq = 0;

export function makeNotification(over: Partial<InAppNotification> = {}): InAppNotification {
  seq += 1;
  return {
    id: `n-${seq}`,
    notification_key: "review_received",
    title: `Notification ${seq}`,
    body: `Body ${seq}`,
    icon_url: null,
    action_url: "/reviews",
    is_read: false,
    read_at: null,
    created_at: new Date(Date.UTC(2026, 11, 20, 12, 0, 0) - seq * 60_000).toISOString(),
    category: "activity",
    ...over,
  };
}

/** `count` notifications, newest first, cycling through the categories. */
export function makeNotifications(count: number, over: Partial<InAppNotification> = {}): InAppNotification[] {
  const cats: NotificationCategory[] = ["activity", "billing", "security", "account"];
  return Array.from({ length: count }, (_, i) =>
    makeNotification({ title: `Notification ${i + 1}`, category: cats[i % cats.length], ...over }),
  );
}

function listEnvelope(data: InAppNotification[], page: number, pageSize: number, total: number) {
  return {
    success: true,
    message: "ok",
    data,
    errors: [],
    metadata: { request_id: "req-test", page, page_size: pageSize, total },
  };
}

const failure = { success: false, message: "boom", data: null, errors: [], metadata: null };

function ok<T>(data: T) {
  return { success: true, message: "ok", data, errors: [], metadata: null };
}

export type FakeBackendOptions = {
  /**
   * An older notification-service (before R1): no `category` on items, no `by_category` on the unread count, and
   * the `category` / `unread_only` parameters are ignored.
   */
  legacy?: boolean;
  /** Fail `GET /notifications` with a 500 (until `state.failList` is set back to false). */
  failList?: boolean;
  /** Fail `POST /notifications/{id}/read` with a 500. */
  failRead?: boolean;
  /** Store the read, then answer 500: the change happened and only the answer is lost. */
  loseReadAnswer?: boolean;
  /** Fail `POST /notifications/read-all` with a 500. */
  failReadAll?: boolean;
  /** Fail `GET /notifications/unread-count` with a 500. */
  failCount?: boolean;
  /** Delay before `POST /notifications/{id}/read` answers. */
  readDelayMs?: number;
  /**
   * `POST /notifications/realtime/ticket`: `"on"` mints `ticket-1`, `ticket-2`, …; `"off"` (default) answers 404, as
   * a backend with real-time switched off or one from before R2 does; `"unavailable"` answers 503.
   */
  realtime?: "on" | "off" | "unavailable";
};

/**
 * An in-memory notification-service for one user, wired into MSW. Filters, paging, ordering and `total` follow
 * R1's contract; `requests` records every list query and `events` the order of read calls.
 */
export function installNotificationBackend(initial: InAppNotification[], options: FakeBackendOptions = {}) {
  const state = {
    items: initial.map((n) => ({ ...n })),
    legacy: options.legacy ?? false,
    failList: options.failList ?? false,
    failRead: options.failRead ?? false,
    loseReadAnswer: options.loseReadAnswer ?? false,
    failReadAll: options.failReadAll ?? false,
    failCount: options.failCount ?? false,
    readDelayMs: options.readDelayMs ?? 0,
    listRequests: [] as URLSearchParams[],
    events: [] as string[],
    readAllCalls: 0,
    realtime: options.realtime ?? "off",
    /** Every ticket minted, in order. */
    tickets: [] as string[],
    ticketRequests: 0,
  };

  const strip = (n: InAppNotification): InAppNotification => {
    if (!state.legacy) return n;
    const { category: _category, ...rest } = n;
    void _category;
    return rest as InAppNotification;
  };

  server.use(
    http.get(`${NOTIF_BASE}/notifications/unread-count`, () => {
      if (state.failCount) return HttpResponse.json(failure, { status: 500 });
      const unread = state.items.filter((n) => !n.is_read);
      if (state.legacy) return HttpResponse.json(ok({ unread_count: unread.length }));
      const by_category = { activity: 0, billing: 0, security: 0, account: 0 };
      for (const n of unread) if (n.category) by_category[n.category] += 1;
      return HttpResponse.json(ok({ unread_count: unread.length, by_category }));
    }),
    http.get(`${NOTIF_BASE}/notifications`, ({ request }) => {
      const sp = new URL(request.url).searchParams;
      state.listRequests.push(sp);
      if (state.failList) {
        return HttpResponse.json({ success: false, message: "boom", data: null, errors: [], metadata: null }, { status: 500 });
      }
      const page = Number(sp.get("page") ?? 1);
      const pageSize = Number(sp.get("page_size") ?? 25);
      let rows = state.items;
      if (!state.legacy) {
        const cats = sp.getAll("category");
        if (cats.length) rows = rows.filter((n) => n.category && cats.includes(n.category));
        if (sp.get("unread_only") === "true") rows = rows.filter((n) => !n.is_read);
      }
      const slice = rows.slice((page - 1) * pageSize, page * pageSize).map(strip);
      return HttpResponse.json(listEnvelope(slice, page, pageSize, rows.length));
    }),
    http.post(`${NOTIF_BASE}/notifications/realtime/ticket`, () => {
      state.ticketRequests += 1;
      if (state.realtime !== "on") {
        const status = state.realtime === "unavailable" ? 503 : 404;
        return HttpResponse.json({ success: false, message: "Not found", data: null, errors: [], metadata: null }, { status });
      }
      const ticket = `ticket-${state.tickets.length + 1}`;
      state.tickets.push(ticket);
      return HttpResponse.json(
        ok({ ticket, expires_in: 30, stream_path: "/api/v1/notifications/realtime/stream", heartbeat_seconds: 25 }),
      );
    }),
    http.post(`${NOTIF_BASE}/notifications/read-all`, () => {
      state.readAllCalls += 1;
      if (state.failReadAll) return HttpResponse.json(failure, { status: 500 });
      let marked = 0;
      for (const n of state.items) {
        if (!n.is_read) {
          n.is_read = true;
          n.read_at = "2026-12-23T10:00:00Z";
          marked += 1;
        }
      }
      return HttpResponse.json(ok({ marked_read: marked }));
    }),
    http.post(`${NOTIF_BASE}/notifications/:id/read`, async ({ params }) => {
      const id = String(params.id);
      state.events.push(`read-start:${id}`);
      if (state.readDelayMs) await delay(state.readDelayMs);
      if (state.failRead) {
        state.events.push(`read-failed:${id}`);
        return HttpResponse.json({ success: false, message: "boom", data: null, errors: [], metadata: null }, { status: 500 });
      }
      const n = state.items.find((x) => x.id === id);
      if (!n) return HttpResponse.json({ success: false, message: "Not found", data: null, errors: [], metadata: null }, { status: 404 });
      n.is_read = true;
      n.read_at = "2026-12-23T10:00:00Z";
      state.events.push(`read-done:${id}`);
      if (state.loseReadAnswer) return HttpResponse.json(failure, { status: 500 });
      return HttpResponse.json(ok(strip(n)));
    }),
  );

  return state;
}

/** The list queries made so far, as plain `key=value&…` strings (sorted, so order does not matter). */
export function listQueries(state: { listRequests: URLSearchParams[] }): string[] {
  return state.listRequests.map((sp) =>
    [...sp.entries()]
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join("&"),
  );
}
