import { Bell, CreditCard, ShieldCheck, Sparkles, UserCog, type LucideIcon } from "lucide-react";
import type {
  InAppNotification,
  NotificationCategory,
  NotificationPreferences,
  NotificationPreferencesUpdateInput,
  UnreadCount,
} from "@/types/notification";

/** In the backend's order (`NotificationGroup`): the order the filters are shown in. */
export const NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = ["activity", "billing", "security", "account"];

export const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; description: string; icon: LucideIcon }
> = {
  activity: { label: "Activity", description: "Reviews, Google Business posts and automations", icon: Sparkles },
  billing: { label: "Billing", description: "Payments, subscriptions and your plan", icon: CreditCard },
  security: { label: "Security", description: "Sign-in and account security", icon: ShieldCheck },
  account: { label: "Account", description: "Connected accounts and system notices", icon: UserCog },
};

/** For a notification without a known category (an older backend, a removed template, a future group). */
export const FALLBACK_ICON = Bell;

export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return typeof value === "string" && (NOTIFICATION_CATEGORIES as readonly string[]).includes(value);
}

/** The notification's category, or `null` when the backend sent none or one this website does not know. */
export function categoryOf(notification: Pick<InAppNotification, "category">): NotificationCategory | null {
  return isNotificationCategory(notification.category) ? notification.category : null;
}

/**
 * Whether the backend has the category and unread filters (R1). Both arrived with `by_category` on the unread count,
 * so its presence is the signal; until the count has loaded, the answer is "no", so no filter is ever offered that
 * the backend would silently ignore.
 */
export function filtersSupported(unread: UnreadCount | undefined): boolean {
  const byCategory = unread?.by_category;
  return !!byCategory && typeof byCategory === "object";
}

/**
 * Where a notification's link may take the browser: an in-app path only. The backend already stores nothing else
 * (`safe_action_url`); this is a second check so a bad value can never become `javascript:` or another site.
 */
export function safeInAppPath(url: string | null | undefined): string | null {
  if (!url || !url.startsWith("/") || url.startsWith("//") || url.startsWith("/\\")) return null;
  for (const ch of url) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return null; // control characters
  }
  return url;
}

/**
 * Where opening a notification goes, or `null` to stay. Notifications stored before the backend corrected its links
 * (Phase 0) keep the old ones: a full URL on this website, or a page that never existed. Those are sent to the page
 * the corrected templates use. The backend's security alerts link to `/settings`; here that means its Security tab.
 */
export function notificationHref(
  { action_url, category }: Pick<InAppNotification, "action_url" | "category">,
  origin: string = window.location.origin,
): string | null {
  const path = safeInAppPath(action_url?.startsWith(`${origin}/`) ? action_url.slice(origin.length) : action_url);
  if (!path) return null;
  const pathname = path.split(/[?#]/, 1)[0];
  if (pathname === "/usage") return "/billing";
  if (pathname === "/settings/instagram" || pathname.startsWith("/automations/")) return "/instagram";
  if (path === "/settings" && category === "security") return "/settings?tab=security";
  return path;
}

/** Whether `saved` is a well-formed answer that already has every value in `input`. */
export function preferencesInclude(
  saved: NotificationPreferences | null | undefined,
  input: NotificationPreferencesUpdateInput,
): boolean {
  if (typeof saved?.marketing_opt_in !== "boolean" || !saved.optional_channels) return false;
  if (input.marketing_opt_in !== undefined && saved.marketing_opt_in !== input.marketing_opt_in) return false;
  return Object.entries(input.optional_channels ?? {}).every(([key, on]) => saved.optional_channels[key] === on);
}

/** Badge text: never more than three characters. */
export function badgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}
