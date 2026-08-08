"use client";

import { SettingsLayout } from "@/components/shared/settings-layout";
import { BillingOverviewPanel } from "@/components/billing/billing-overview-panel";
import { BillingPlansPanel } from "@/components/billing/billing-plans-panel";
import { BillingUsagePanel } from "@/components/billing/billing-usage-panel";
import { BillingInvoicesPanel } from "@/components/billing/billing-invoices-panel";
import { BillingPaymentsPanel } from "@/components/billing/billing-payments-panel";

export default function BillingPage() {
  return (
    <SettingsLayout
      crumb="Account / Billing"
      title="Billing"
      description="Your plan, usage, and payment history."
      sections={[
        { id: "overview", label: "Overview", content: <BillingOverviewPanel /> },
        { id: "plans", label: "Plans & Upgrade", content: <BillingPlansPanel /> },
        { id: "usage", label: "Usage", content: <BillingUsagePanel /> },
        { id: "invoices", label: "Invoices", content: <BillingInvoicesPanel /> },
        { id: "payments", label: "Payment History", content: <BillingPaymentsPanel /> },
      ]}
    />
  );
}
