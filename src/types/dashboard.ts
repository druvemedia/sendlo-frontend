export interface DashboardStat {
  id: string;
  label: string;
  value: number;
  formattedValue: string;
  delta: number;
  trend: "up" | "down" | "flat";
}

export interface TimeSeriesPoint {
  date: string;
  messages: number;
  comments: number;
  ctr: number;
}

export interface RecentActivityItem {
  id: string;
  type: "message_sent" | "automation_triggered" | "account_disconnected" | "keyword_matched";
  title: string;
  description: string;
  timestamp: string;
}
