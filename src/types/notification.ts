/**
 * The four website groups notification-service puts every in-app notification in (backend R1,
 * `app/core/notification_categories.py`): activity (reviews, Google Business posts, automations), billing,
 * security, account (connections and system).
 */
export type NotificationCategory = "activity" | "billing" | "security" | "account";

export interface InAppNotification {
  id: string;
  notification_key: string;
  title: string;
  body: string;
  /** Despite the name, a fixed icon identifier from the template (e.g. `"review"`), not a URL. Not rendered. */
  icon_url: string | null;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  /** Absent on a backend older than R1; `null` when the template is gone. Read it through `categoryOf`. */
  category?: NotificationCategory | null;
}

export interface UnreadCount {
  unread_count: number;
  /** Unread per group, every group present. Absent on a backend older than R1, which has neither the category nor
   * the unread filter — `filtersSupported` reads that. */
  by_category?: Partial<Record<NotificationCategory, number>>;
}

export interface MarkAllReadResult {
  marked_read: number;
}

/** One page of the in-app list. */
export interface NotificationListQuery {
  page: number;
  pageSize: number;
  category?: NotificationCategory;
  unreadOnly?: boolean;
}

export interface NotificationPage {
  items: InAppNotification[];
  /** Every notification matching the filters (`metadata.total`); the item count if a backend leaves it out. */
  total: number;
}

// `optional_channels` keys are validated backend-side against its own known channel-key set
// (email/push/in_app today) — not enumerated here, since new keys can be added server-side without
// a frontend type change. The settings panel shows only the channels that reach a website user (email, in_app).
// Neither field affects a MANDATORY notification: in-app workflow failures are one, so no setting stops them.
export interface NotificationPreferences {
  marketing_opt_in: boolean;
  optional_channels: Record<string, boolean>;
}

export interface NotificationPreferencesUpdateInput {
  marketing_opt_in?: boolean;
  optional_channels?: Record<string, boolean>;
}

/**
 * `POST /notifications/realtime/ticket` (backend R2). The ticket is single-use and opens one socket within
 * `expires_in` seconds; `stream_path` is not used (the website builds the stream URL from its own API base).
 */
export interface NotificationRealtimeTicket {
  ticket: string;
  expires_in: number;
  stream_path?: string;
  heartbeat_seconds?: number;
}
