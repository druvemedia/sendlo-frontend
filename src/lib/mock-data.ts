import type { InstagramPost } from "@/types/instagram-post";
import type { DashboardStat, TimeSeriesPoint, RecentActivityItem } from "@/types/dashboard";
import type { DmTemplate, Contact, Invoice, Integration, AppNotification } from "@/types/misc";

// mockUser, mockInstagramAccounts, and mockAutomations (and the mock branches
// they fed) were removed — auth-service, instagram-service, and
// automation-service are all fully real, integrated backend features now.
// See src/services/{auth,instagram,automation}.service.ts. mockPosts remains:
// no posts/media endpoint exists in this backend (guide §00 §3.6).

export const mockPosts: InstagramPost[] = Array.from({ length: 9 }).map((_, i) => ({
  id: `post_${i + 1}`,
  accountId: "ig_1",
  thumbnailUrl: `https://picsum.photos/seed/sendlo-${i + 1}/480/480`,
  caption:
    i % 3 === 0
      ? "Comment 'link' to get the free ebook 📚"
      : i % 3 === 1
        ? "New course drop! Comment 'course' below 👇"
        : "Behind the scenes of our latest shoot ✨",
  type: i % 4 === 0 ? "reel" : i % 4 === 1 ? "carousel" : "post",
  publishedAt: new Date(Date.now() - i * 86400000 * 2).toISOString(),
  status: i === 8 ? "draft" : "published",
  automationActive: i % 3 !== 2,
  stats: {
    likes: Math.round(1200 + Math.random() * 8000),
    comments: Math.round(40 + Math.random() * 600),
    reach: Math.round(10000 + Math.random() * 90000),
  },
}));

export const mockDashboardStats: DashboardStat[] = [
  { id: "accounts", label: "Connected Accounts", value: 3, formattedValue: "3", delta: 0, trend: "flat" },
  { id: "messages_today", label: "Messages Sent Today", value: 842, formattedValue: "842", delta: 12.4, trend: "up" },
  { id: "comments_triggered", label: "Comments Triggered", value: 1290, formattedValue: "1,290", delta: 8.1, trend: "up" },
  { id: "conversion_rate", label: "Conversion Rate", value: 34.2, formattedValue: "34.2%", delta: -2.3, trend: "down" },
  { id: "followers_gained", label: "Followers Gained", value: 512, formattedValue: "512", delta: 5.6, trend: "up" },
  { id: "clicks", label: "Clicks", value: 3104, formattedValue: "3,104", delta: 15.9, trend: "up" },
];

export function generateTimeSeries(days: number): TimeSeriesPoint[] {
  return Array.from({ length: days }).map((_, i) => {
    const date = new Date(Date.now() - (days - i - 1) * 86400000);
    const messages = Math.round(200 + Math.random() * 400 + i * 3);
    const comments = Math.round(messages * (0.5 + Math.random() * 0.3));
    return {
      date: date.toISOString().slice(0, 10),
      messages,
      comments,
      ctr: Math.round((25 + Math.random() * 30) * 10) / 10,
    };
  });
}

export const mockRecentActivity: RecentActivityItem[] = [
  { id: "act_1", type: "message_sent", title: "DM sent to @jane_doe", description: "Ebook Link Drop automation triggered", timestamp: new Date(Date.now() - 5 * 60000).toISOString() },
  { id: "act_2", type: "keyword_matched", title: "Keyword 'course' matched", description: "On post: New course drop!", timestamp: new Date(Date.now() - 22 * 60000).toISOString() },
  { id: "act_3", type: "automation_triggered", title: "Coupon Code Reply triggered", description: "3 new comments matched", timestamp: new Date(Date.now() - 55 * 60000).toISOString() },
  { id: "act_4", type: "account_disconnected", title: "@old.brand.page disconnected", description: "Instagram token expired", timestamp: new Date(Date.now() - 3 * 3600000).toISOString() },
  { id: "act_5", type: "message_sent", title: "DM sent to @rahul.codes", description: "Free Template Pack automation triggered", timestamp: new Date(Date.now() - 5 * 3600000).toISOString() },
];

export const mockTemplates: DmTemplate[] = [
  { id: "tpl_1", name: "Free Ebook Delivery", category: "lead-magnet", message: "Hey {{name}} 👋 here's your free ebook: {{link}}", updatedAt: "2026-06-20T10:00:00Z", archived: false },
  { id: "tpl_2", name: "Course Waitlist", category: "course", message: "Thanks for your interest {{username}}! Join the waitlist here: {{link}}", updatedAt: "2026-06-18T10:00:00Z", archived: false },
  { id: "tpl_3", name: "10% Off Coupon", category: "coupon", message: "Here's your code: SAVE10. Shop now: {{link}}", updatedAt: "2026-06-10T10:00:00Z", archived: false },
  { id: "tpl_4", name: "Sales Page Redirect", category: "sales", message: "Hey {{name}}, check out the offer here: {{link}}", updatedAt: "2026-05-30T10:00:00Z", archived: true },
  { id: "tpl_5", name: "General Link Share", category: "general", message: "Hey 👋 here's the link you asked for: {{link}}", updatedAt: "2026-05-12T10:00:00Z", archived: false },
];

export const mockContacts: Contact[] = Array.from({ length: 24 }).map((_, i) => ({
  id: `contact_${i + 1}`,
  username: `follower_${i + 1}`,
  avatarUrl: `https://i.pravatar.cc/150?img=${(i % 60) + 1}`,
  firstInteraction: new Date(Date.now() - (60 - i) * 86400000).toISOString(),
  lastInteraction: new Date(Date.now() - i * 43200000).toISOString(),
  tags: i % 3 === 0 ? ["customer"] : i % 3 === 1 ? ["lead"] : ["engaged"],
  totalMessages: Math.round(1 + Math.random() * 12),
  automationsTriggered: Math.round(1 + Math.random() * 4),
}));

export const mockInvoices: Invoice[] = Array.from({ length: 6 }).map((_, i) => ({
  id: `inv_${1000 + i}`,
  date: new Date(Date.now() - i * 30 * 86400000).toISOString(),
  amount: 49,
  status: i === 0 ? "pending" : "paid",
  pdfUrl: "#",
}));

export const mockIntegrations: Integration[] = [
  { id: "instagram", name: "Instagram", description: "Sync comments and DMs from your Instagram accounts.", icon: "instagram", status: "connected", lastSync: new Date(Date.now() - 5 * 60000).toISOString() },
  { id: "telegram", name: "Telegram", description: "Forward automation activity to a Telegram bot.", icon: "send", status: "not_connected" },
  { id: "whatsapp", name: "WhatsApp", description: "Extend automations to WhatsApp Business.", icon: "message-circle", status: "not_connected" },
  { id: "discord", name: "Discord", description: "Post alerts to a Discord channel.", icon: "gamepad-2", status: "not_connected" },
  { id: "slack", name: "Slack", description: "Get automation alerts in Slack.", icon: "slack", status: "connected", lastSync: new Date(Date.now() - 3600000).toISOString() },
  { id: "sheets", name: "Google Sheets", description: "Export contacts and analytics to Sheets.", icon: "sheet", status: "not_connected" },
  { id: "zapier", name: "Zapier", description: "Connect Sendlo to 5,000+ apps.", icon: "zap", status: "not_connected" },
  { id: "make", name: "Make", description: "Build advanced automation scenarios.", icon: "workflow", status: "not_connected" },
  { id: "webhook", name: "Webhook", description: "Send raw event payloads to any URL.", icon: "webhook", status: "connected", lastSync: new Date(Date.now() - 86400000).toISOString() },
];

export const mockNotifications: AppNotification[] = [
  { id: "n1", type: "automation_failed", title: "Automation failed", description: "\"Coupon Code Reply\" failed to send 3 messages", read: false, createdAt: new Date(Date.now() - 10 * 60000).toISOString() },
  { id: "n2", type: "account_disconnected", title: "Instagram disconnected", description: "@old.brand.page needs to be reconnected", read: false, createdAt: new Date(Date.now() - 3 * 3600000).toISOString() },
  { id: "n3", type: "plan_expiring", title: "Plan renews soon", description: "Your Pro plan renews in 3 days", read: true, createdAt: new Date(Date.now() - 86400000).toISOString() },
  { id: "n4", type: "new_feature", title: "New: UTM builder", description: "Track link performance with the new UTM builder", read: true, createdAt: new Date(Date.now() - 2 * 86400000).toISOString() },
];
