export interface InAppNotification {
  id: string;
  notification_key: string;
  title: string;
  body: string;
  icon_url: string | null;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface UnreadCount {
  unread_count: number;
}

export interface MarkAllReadResult {
  marked_read: number;
}

// `optional_channels` keys are validated backend-side against its own known channel-key set
// (email/push/in_app today) — not enumerated here, since new keys can be added server-side without
// a frontend type change; render whatever keys come back rather than assuming a fixed set.
export interface NotificationPreferences {
  marketing_opt_in: boolean;
  optional_channels: Record<string, boolean>;
}

export interface NotificationPreferencesUpdateInput {
  marketing_opt_in?: boolean;
  optional_channels?: Record<string, boolean>;
}
