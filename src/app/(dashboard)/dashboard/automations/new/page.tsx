import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { AutomationWizard } from "@/features/automation/components/automation-wizard";
import { AutomationCapabilityGate } from "@/features/automation/components/automation-capability-gate";

export const metadata: Metadata = { title: "Create automation — Sendlo" };

export default function NewAutomationPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Create automation" description="Set up a new keyword-triggered DM in a few steps." />
      <AutomationCapabilityGate>
        <AutomationWizard />
      </AutomationCapabilityGate>
    </div>
  );
}
