import type { ComponentType } from "react";
import {
  Home,
  Inbox,
  Users,
  Camera,
  MessageCircle,
  Star,
  Zap,
  Megaphone,
  BarChart3,
  CreditCard,
  UsersRound,
  LayoutGrid,
  Settings,
  HelpCircle,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  /** Only `true` for pages that actually exist today — everything else renders as a non-interactive
   * "Planned" row rather than a dead link, per the roadmap-not-dead-link decision in the dashboard plan. */
  enabled: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Main",
    items: [
      { label: "Home", href: "/dashboard", icon: Home, enabled: true },
      { label: "Inbox", href: "/inbox", icon: Inbox, enabled: false },
      { label: "Contacts", href: "/contacts", icon: Users, enabled: false },
    ],
  },
  {
    label: "Channels",
    items: [
      { label: "Instagram", href: "/instagram", icon: Camera, enabled: false },
      { label: "WhatsApp", href: "/whatsapp", icon: MessageCircle, enabled: false },
      { label: "Reviews", href: "/reviews", icon: Star, enabled: false },
    ],
  },
  {
    label: "Grow",
    items: [
      { label: "Auto Replies", href: "/automations", icon: Zap, enabled: false },
      { label: "Campaigns", href: "/campaigns", icon: Megaphone, enabled: false },
      { label: "Analytics", href: "/analytics", icon: BarChart3, enabled: false },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Billing", href: "/billing", icon: CreditCard, enabled: false },
      { label: "Team", href: "/team", icon: UsersRound, enabled: false },
      { label: "Integrations", href: "/integrations", icon: LayoutGrid, enabled: false },
      { label: "Settings", href: "/settings", icon: Settings, enabled: false },
      { label: "Support", href: "/support", icon: HelpCircle, enabled: false },
    ],
  },
];
