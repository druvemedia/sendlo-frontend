import type { ComponentType } from "react";
import { Home, Camera, CreditCard, Settings, BarChart3, Star, MapPin } from "lucide-react";
// Planned nav items are commented out below (not built yet) — uncomment the icon(s) you need here
// alongside their entry in NAV_GROUPS when ready to build:
// import { Inbox, Users, MessageCircle, Zap, Megaphone, UsersRound, LayoutGrid, HelpCircle } from "lucide-react";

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
      { label: "Analytics", href: "/analytics", icon: BarChart3, enabled: true },
      // { label: "Contacts", href: "/contacts", icon: Users, enabled: false },
    ],
  },
  {
    label: "Communication",
    items: [
      { label: "Instagram", href: "/instagram", icon: Camera, enabled: true },
      // { label: "Inbox", href: "/inbox", icon: Inbox, enabled: false },
      // { label: "WhatsApp", href: "/whatsapp", icon: MessageCircle, enabled: false },
      { label: "Reviews", href: "/reviews", icon: Star, enabled: true },
      { label: "Google Business", href: "/gmb", icon: MapPin, enabled: true },
    ],
  },
  // {
  //   label: "Grow",
  //   items: [
  //     { label: "Auto Replies", href: "/automations", icon: Zap, enabled: false },
  //     { label: "Campaigns", href: "/campaigns", icon: Megaphone, enabled: false },
  //   ],
  // },
  {
    label: "Account",
    items: [
      { label: "Billing", href: "/billing", icon: CreditCard, enabled: true },
      // { label: "Team", href: "/team", icon: UsersRound, enabled: false },
      // { label: "Integrations", href: "/integrations", icon: LayoutGrid, enabled: false },
      { label: "Settings", href: "/settings", icon: Settings, enabled: true },
      // { label: "Support", href: "/support", icon: HelpCircle, enabled: false },
    ],
  },
];

/** Routes that render their own full-height left workspace nav (ChannelWorkspaceLayout) — the app
 * sidebar collapses to an icon rail on these so the two navs don't compete for width. */
const WORKSPACE_ROUTE_PREFIXES = ["/instagram", "/whatsapp", "/reviews", "/gmb"];

export function isWorkspaceRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return WORKSPACE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
