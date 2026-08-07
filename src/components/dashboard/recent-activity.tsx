import { History } from "lucide-react";
import { EmptyPanel } from "@/components/shared/empty-panel";

export function RecentActivity() {
  return (
    <EmptyPanel icon={History} title="Recent Activity" message="Your recent actions will appear here." />
  );
}
