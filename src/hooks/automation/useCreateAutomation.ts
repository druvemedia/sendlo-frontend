import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";
import { getDisplayMessage, isCapabilityError } from "@/lib/error-messages";
import type { AutomationCreateInput } from "@/types/automation";

export function useCreateAutomation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AutomationCreateInput) => automationService.create(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.automations });
      // Publishing a first automation is the other high-stakes onboarding
      // moment (FOUNDER_REVIEW.md) — the description points at what to do
      // next (the detail page's "Build workflow" action) rather than leaving
      // this the same generic weight as any other toast in the app.
      toast.success("Automation created", {
        description: "It's live. Add more steps anytime from its detail page.",
      });
    },
    onError: (err) => {
      // AutomationCapabilityGate checks capabilities proactively before this
      // ever runs, but state can change between that check and this call
      // (e.g. the Instagram token expiring mid-session) — guide §01 §9.2
      // point 2. getDisplayMessage() is the single shared capability-message
      // mapping (guide §19.7); this is the defensive fallback for that race.
      if (isCapabilityError(err)) {
        toast.error(getDisplayMessage(err));
      } else if (err instanceof ApiError && err.status === 409) {
        toast.error("An automation with this keyword already exists on this account");
      } else if (err instanceof ApiError && err.fieldErrors.some((e) => e.code === "InvalidRegex")) {
        toast.error("That regex pattern isn't valid");
      } else {
        toast.error("Couldn't create the automation");
      }
    },
  });
}
