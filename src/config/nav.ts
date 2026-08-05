import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Zap,
  MessageSquareText,
  Camera,
  LineChart,
  // Users,
  // Megaphone,
  // Plug,
  CreditCard,
  Settings,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

// Commented-out entries below have zero backend support today (confirmed
// against the frontend handbook §18-not-implemented.md / §00 §3.6) — no
// contacts, campaign, or integrations endpoint exists anywhere in
// auth-service/instagram-service/automation-service/payment-service. Hidden
// from nav rather than shown as broken; the page files themselves are
// untouched. Uncomment (and restore the matching icon import above) once a
// real backend exists for the feature.
//
// Media (instagram-service) is real now too (see
// INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §5) but has no flat top-level
// nav slot — it's per-account (list/sync scoped to one instagram_account_id),
// reachable via a "Media library" action on each Instagram Accounts card.
//
// No separate "Keywords" item either — it was a client-side view over
// GET /automation with zero information the Automations table doesn't already
// show (keyword, account, match type, priority, status). Kept as one section
// instead of two identical ones. Help moved into the user menu (topbar) —
// it's a static FAQ/docs shell, not something worth a full sidebar slot.
export const SIDEBAR_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Automations", href: "/dashboard/automations", icon: Zap },
  { label: "Message Templates", href: "/dashboard/templates", icon: MessageSquareText },
  { label: "Instagram Accounts", href: "/dashboard/instagram-accounts", icon: Camera },
  { label: "Analytics", href: "/dashboard/analytics", icon: LineChart },
  // { label: "Contacts", href: "/dashboard/contacts", icon: Users }, // TODO(backend): message_deliveries has zero API exposure — see 18-not-implemented.md §18.9
  // { label: "Campaigns", href: "/dashboard/campaigns", icon: Megaphone }, // TODO(backend): no campaign entity — automation is the closest concept
  // { label: "Integrations", href: "/dashboard/integrations", icon: Plug }, // TODO(backend): none of Zapier/Slack/WhatsApp/etc. exist
];

export const SIDEBAR_NAV_BOTTOM: NavItem[] = [
  // Billing is real (payment-service, Razorpay-based) — confirmed against the
  // live backend and 18-not-implemented.md §18.2's correction pass. Protected
  // but NOT capability-gated (§14 Navigation Guide §14.1).
  { label: "Billing", href: "/dashboard/billing", icon: CreditCard },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

// Billing replaces Analytics here (FOUNDER_REVIEW.md, "Billing demoted on
// mobile" finding): Billing is the direct revenue-path screen and was
// previously reachable only via the hamburger drawer, one tap further away
// than Analytics. Analytics stays reachable there — same drawer every other
// non-bottom-bar section (Message Templates) already uses.
export const MOBILE_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Automations", href: "/dashboard/automations", icon: Zap },
  { label: "Instagram Accounts", href: "/dashboard/instagram-accounts", icon: Camera },
  { label: "Billing", href: "/dashboard/billing", icon: CreditCard },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];
