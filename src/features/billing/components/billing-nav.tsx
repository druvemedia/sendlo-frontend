"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const BILLING_NAV = [
  { label: "Plans", href: "/dashboard/billing/plans" },
  { label: "Subscription", href: "/dashboard/billing/subscription" },
  { label: "Payments", href: "/dashboard/billing/payments" },
  { label: "Invoices", href: "/dashboard/billing/invoices" },
];

// Billing is protected but NOT capability-gated (frontend handbook §14
// Navigation Guide §14.1) — this sub-nav sits directly under
// (dashboard)/dashboard/billing/*, a sibling of, not nested inside, the
// automations capability-gate layout.
export function BillingNav() {
  const pathname = usePathname();
  return (
    <nav className="flex w-fit gap-1 rounded-lg bg-muted p-[3px]">
      {BILLING_NAV.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-md px-3 py-1 text-sm font-medium transition-colors",
              active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
