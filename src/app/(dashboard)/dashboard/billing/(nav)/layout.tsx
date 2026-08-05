import { PageHeader } from "@/components/shared/page-header";
import { BillingNav } from "@/features/billing/components/billing-nav";

// Every billing/* page (plans, subscription, payments, invoices) repeated the
// same header + sub-nav pair — factored here the same way automations/layout.tsx
// already factors AutomationCapabilityGate for its own route subtree.
export default function BillingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Billing" description="Plans, subscription, payments, and invoices." />
      <BillingNav />
      {children}
    </div>
  );
}
