import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Zap,
  Image,
  MessageSquareText,
  KeyRound,
  Camera,
  LineChart,
  Users,
  Megaphone,
  Plug,
  CreditCard,
  Settings,
  HelpCircle,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const SIDEBAR_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Automations", href: "/dashboard/automations", icon: Zap },
  { label: "Posts", href: "/dashboard/posts", icon: Image },
  { label: "DM Templates", href: "/dashboard/templates", icon: MessageSquareText },
  { label: "Keywords", href: "/dashboard/keywords", icon: KeyRound },
  { label: "Instagram Accounts", href: "/dashboard/instagram-accounts", icon: Camera },
  { label: "Analytics", href: "/dashboard/analytics", icon: LineChart },
  { label: "Contacts", href: "/dashboard/contacts", icon: Users },
  { label: "Campaigns", href: "/dashboard/campaigns", icon: Megaphone },
  { label: "Integrations", href: "/dashboard/integrations", icon: Plug },
];

export const SIDEBAR_NAV_BOTTOM: NavItem[] = [
  { label: "Billing", href: "/dashboard/billing", icon: CreditCard },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Help", href: "/dashboard/help", icon: HelpCircle },
];

export const MOBILE_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Automations", href: "/dashboard/automations", icon: Zap },
  { label: "Analytics", href: "/dashboard/analytics", icon: LineChart },
  { label: "Contacts", href: "/dashboard/contacts", icon: Users },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];
