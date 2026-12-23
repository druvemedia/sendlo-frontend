import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";
import { notification, notificationListPath } from "@/api/notification";
import { setAuthenticated } from "@/test/review-test-utils";
import { NOTIF_BASE, makeNotification } from "@/test/notification-test-utils";

beforeEach(() => setAuthenticated());

describe("notificationListPath", () => {
  it("always sends page and page_size, and no filter by default", () => {
    expect(notificationListPath({ page: 1, pageSize: 10 })).toBe("/notifications?page=1&page_size=10");
  });

  it("adds category and unread_only only when set", () => {
    expect(notificationListPath({ page: 3, pageSize: 20, category: "billing", unreadOnly: true })).toBe(
      "/notifications?page=3&page_size=20&category=billing&unread_only=true",
    );
    expect(notificationListPath({ page: 1, pageSize: 20, unreadOnly: false })).toBe("/notifications?page=1&page_size=20");
  });
});

describe("notification.listPage", () => {
  it("returns the items and the backend's filtered total", async () => {
    const rows = [makeNotification(), makeNotification()];
    let seen = "";
    server.use(
      http.get(`${NOTIF_BASE}/notifications`, ({ request }) => {
        seen = new URL(request.url).search;
        return HttpResponse.json({
          success: true,
          message: "ok",
          data: rows,
          errors: [],
          metadata: { request_id: "r", page: 2, page_size: 2, total: 37 },
        });
      }),
    );
    const page = await notification.listPage({ page: 2, pageSize: 2, category: "security" });
    expect(seen).toBe("?page=2&page_size=2&category=security");
    expect(page.items.map((n) => n.id)).toEqual(rows.map((n) => n.id));
    expect(page.total).toBe(37);
  });

  it("falls back to the item count when an older backend sends no total", async () => {
    server.use(
      http.get(`${NOTIF_BASE}/notifications`, () =>
        HttpResponse.json({ success: true, message: "ok", data: [makeNotification()], errors: [], metadata: null }),
      ),
    );
    expect((await notification.listPage({ page: 1, pageSize: 10 })).total).toBe(1);
  });

  it("treats a non-array data payload as no items", async () => {
    server.use(
      http.get(`${NOTIF_BASE}/notifications`, () =>
        HttpResponse.json({ success: true, message: "ok", data: null, errors: [], metadata: null }),
      ),
    );
    expect(await notification.listPage({ page: 1, pageSize: 10 })).toEqual({ items: [], total: 0 });
  });
});

describe("notification.markRead", () => {
  it("encodes the id in the path", async () => {
    let path = "";
    server.use(
      http.post(`${NOTIF_BASE}/notifications/:id/read`, ({ request }) => {
        path = new URL(request.url).pathname;
        return HttpResponse.json({ success: true, message: "ok", data: makeNotification({ is_read: true }), errors: [], metadata: null });
      }),
    );
    await notification.markRead("a/b");
    expect(path).toBe("/api/v1/notifications/a%2Fb/read");
  });
});
