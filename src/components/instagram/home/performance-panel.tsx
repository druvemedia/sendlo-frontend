import { LineChart } from "lucide-react";
import { EmptyPanel } from "@/components/shared/empty-panel";

export function PerformancePanel() {
  return (
    <EmptyPanel
      icon={LineChart}
      title="Performance"
      message="Performance tracking is being built. We'll turn this on automatically once it's ready — no setup needed on your end."
    />
  );
}
