import { Sparkles } from "lucide-react";
import { EmptyPanel } from "@/components/shared/empty-panel";

export function AiSuggestions() {
  return (
    <EmptyPanel
      icon={Sparkles}
      title="AI Suggestions"
      message="Soon, Sendlo AI will highlight opportunities automatically."
    />
  );
}
