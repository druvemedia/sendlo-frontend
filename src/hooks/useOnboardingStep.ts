"use client";

import { useMe } from "@/hooks/auth/useMe";
import { useInstagramStatus } from "@/hooks/instagram/useInstagramStatus";

export type OnboardingStep =
  | "loading"
  | "verify_email"
  | "verify_phone"
  | "connect_instagram"
  | "reconnect_instagram"
  | "complete";

/**
 * Derived, never fetched or stored directly — there's no backend "onboarding status" endpoint.
 * See docs/frontend-handbook/07-state-management.md §7.4. Drives Workspace Overview; does NOT
 * redirect anywhere (unlike the future capability-gated Automation routes) — the Dashboard renders
 * regardless of this step and just surfaces the right CTA.
 */
export function useOnboardingStep(): OnboardingStep {
  const { data: user, isLoading: userLoading } = useMe();
  const { data: igStatus, isLoading: igLoading } = useInstagramStatus();

  if (userLoading || igLoading || !user) return "loading";
  if (!user.email_verified) return "verify_email";
  if (!user.phone_verified) return "verify_phone";
  if (!igStatus?.connected) return "connect_instagram";
  if (!igStatus.token_valid) return "reconnect_instagram";
  return "complete";
}
