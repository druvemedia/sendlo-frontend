import { describe, expect, it } from "vitest";
import {
  CATEGORY_META,
  NOTIFICATION_CATEGORIES,
  badgeCount,
  categoryOf,
  filtersSupported,
  isNotificationCategory,
  notificationHref,
  preferencesInclude,
  safeInAppPath,
} from "@/lib/notifications";

describe("notification categories", () => {
  it("lists the four groups in the backend's order, each with a label and an icon", () => {
    expect(NOTIFICATION_CATEGORIES).toEqual(["activity", "billing", "security", "account"]);
    for (const c of NOTIFICATION_CATEGORIES) {
      expect(CATEGORY_META[c].label).toBeTruthy();
      expect(CATEGORY_META[c].icon).toBeTruthy();
    }
  });

  it("knows only the four groups", () => {
    expect(isNotificationCategory("billing")).toBe(true);
    expect(isNotificationCategory("marketing")).toBe(false);
    expect(isNotificationCategory("BILLING")).toBe(false);
    expect(isNotificationCategory(null)).toBe(false);
    expect(isNotificationCategory(undefined)).toBe(false);
  });

  it("categoryOf returns null for a missing, null or unknown category", () => {
    expect(categoryOf({ category: "security" })).toBe("security");
    expect(categoryOf({ category: null })).toBeNull();
    expect(categoryOf({})).toBeNull();
    expect(categoryOf({ category: "future-group" as never })).toBeNull();
  });
});

describe("filtersSupported", () => {
  it("is true only when the unread count carries by_category (R1 backend)", () => {
    expect(filtersSupported({ unread_count: 2, by_category: { activity: 2, billing: 0, security: 0, account: 0 } })).toBe(true);
    expect(filtersSupported({ unread_count: 2 })).toBe(false);
    expect(filtersSupported({ count: 0 } as never)).toBe(false);
    expect(filtersSupported({ unread_count: 2, by_category: null } as never)).toBe(false);
    expect(filtersSupported(undefined)).toBe(false);
  });
});

describe("safeInAppPath", () => {
  it("allows in-app paths", () => {
    expect(safeInAppPath("/reviews")).toBe("/reviews");
    expect(safeInAppPath("/gmb?tab=posts&id=1")).toBe("/gmb?tab=posts&id=1");
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["reviews"],
    ["https://evil.example/"],
    ["//evil.example/"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/reviews\nSet-Cookie: x"],
    ["/re\tviews"],
    ["/x\u007f"],
  ])("refuses %j", (url) => {
    expect(safeInAppPath(url as string | null | undefined)).toBeNull();
  });
});

describe("notificationHref", () => {
  const APP = "https://app.sendlo.app";
  const href = (action_url: string | null, category: "security" | "activity" | null = "activity") =>
    notificationHref({ action_url, category }, APP);

  it("keeps a current link as it is", () => {
    expect(href("/reviews?business=b1&section=inbox&inboxTab=feedback")).toBe("/reviews?business=b1&section=inbox&inboxTab=feedback");
    expect(href("/instagram")).toBe("/instagram");
  });

  it("sends links stored before the backend corrected them to pages that exist", () => {
    expect(href("/usage")).toBe("/billing");
    expect(href("/settings/instagram")).toBe("/instagram");
    expect(href(`${APP}/automations/a-1`)).toBe("/instagram");
    expect(href(`${APP}/billing`)).toBe("/billing");
  });

  it("opens the Security tab for a security alert only", () => {
    expect(href("/settings", "security")).toBe("/settings?tab=security");
    expect(href("/settings")).toBe("/settings");
  });

  it.each([
    [null],
    ["https://evil.example/billing"],
    ["https://app.sendlo.app.evil.example/billing"],
    ["https://app.sendlo.app@evil.example/"],
    [`${APP}//evil.example`],
    ["javascript:alert(1)"],
  ])("refuses %j", (url) => {
    expect(href(url)).toBeNull();
  });
});

describe("preferencesInclude", () => {
  const saved = { marketing_opt_in: true, optional_channels: { email: false, in_app: true } };

  it("is true only when every requested value is in the answer", () => {
    expect(preferencesInclude(saved, { optional_channels: { email: false } })).toBe(true);
    expect(preferencesInclude(saved, { marketing_opt_in: true })).toBe(true);
    expect(preferencesInclude(saved, { marketing_opt_in: false })).toBe(false);
    expect(preferencesInclude(saved, { optional_channels: { email: true } })).toBe(false);
  });

  it("refuses a malformed answer", () => {
    expect(preferencesInclude(null, {})).toBe(false);
    expect(preferencesInclude({ marketing_opt_in: true } as never, {})).toBe(false);
  });
});

describe("badgeCount", () => {
  it("caps at 99+", () => {
    expect(badgeCount(1)).toBe("1");
    expect(badgeCount(99)).toBe("99");
    expect(badgeCount(100)).toBe("99+");
    expect(badgeCount(5000)).toBe("99+");
  });
});
