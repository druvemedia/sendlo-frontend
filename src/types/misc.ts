export interface DmTemplate {
  id: string;
  name: string;
  category: "sales" | "lead-magnet" | "coupon" | "course" | "general";
  message: string;
  updatedAt: string;
  archived: boolean;
}

export interface Contact {
  id: string;
  username: string;
  avatarUrl: string;
  firstInteraction: string;
  lastInteraction: string;
  tags: string[];
  totalMessages: number;
  automationsTriggered: number;
}

export type PlanId = "free" | "starter" | "pro" | "business";

export interface Invoice {
  id: string;
  date: string;
  amount: number;
  status: "paid" | "pending" | "failed";
  pdfUrl: string;
}

export interface Integration {
  id: string;
  name: string;
  description: string;
  icon: string;
  status: "connected" | "not_connected";
  lastSync?: string;
}

export interface AppNotification {
  id: string;
  type: "automation_failed" | "account_disconnected" | "plan_expiring" | "new_feature";
  title: string;
  description: string;
  read: boolean;
  createdAt: string;
}
