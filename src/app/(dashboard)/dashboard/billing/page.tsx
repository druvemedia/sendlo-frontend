import { redirect } from "next/navigation";

// /dashboard/billing has no content of its own — Subscription is the
// landing tab of the four real billing screens (frontend handbook §14
// Navigation Guide §14.5: plans/subscription/payments/invoices/checkout-callback).
export default function BillingPage() {
  redirect("/dashboard/billing/subscription");
}
