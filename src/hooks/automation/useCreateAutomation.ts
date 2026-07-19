import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";
import { CAPABILITY_CODES } from "@/constants/capabilityCodes";
import type { AutomationCreateInput } from "@/types/automation";

// AutomationCapabilityGate checks capabilities proactively before this ever
// runs, but state can change between that check and this call (e.g. the
// Instagram token expiring mid-session) — guide §01 §9.2 point 2. These
// messages are the defensive fallback for that race.
const CAPABILITY_MESSAGES: Record<string, string> = {
  [CAPABILITY_CODES.EMAIL_NOT_VERIFIED]: "Please verify your email address first.",
  [CAPABILITY_CODES.PHONE_NOT_VERIFIED]: "Please verify your phone number first.",
  [CAPABILITY_CODES.PASSWORD_NOT_SET]: "Please set a password or link a Google account first.",
  [CAPABILITY_CODES.INSTAGRAM_NOT_CONNECTED]: "Please connect your Instagram account first.",
  [CAPABILITY_CODES.INSTAGRAM_RECONNECT_REQUIRED]: "Your Instagram connection has expired. Please reconnect.",
};

export function useCreateAutomation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AutomationCreateInput) => automationService.create(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.automations });
      toast.success("Automation created");
    },
    onError: (err) => {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code && CAPABILITY_MESSAGES[code]) {
        toast.error(CAPABILITY_MESSAGES[code]);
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
