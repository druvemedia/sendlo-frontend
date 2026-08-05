import { AutomationCapabilityGate } from "@/features/automation/components/automation-capability-gate";

// Every /automation/* backend route (list, detail, create, update, delete) is
// capability-gated, not just creation — guide §5 "AUTOMATION-SERVICE" preamble
// and §6.10 ("Automation List... should be unreachable without passing the
// gate"). Wrapping at the layout level covers list/[id]/new uniformly instead
// of gating only the create screen.
export default function AutomationsLayout({ children }: { children: React.ReactNode }) {
  return <AutomationCapabilityGate>{children}</AutomationCapabilityGate>;
}
