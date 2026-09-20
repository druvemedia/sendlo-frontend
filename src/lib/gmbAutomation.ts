import type { GmbAutomationSettings, GmbAutomationSettingsInput, GmbAutomationStatus } from "@/types/gmb";

/** The server's own defaults (contract §5) — what a bare `{}` PUT resets to. */
export const GMB_AUTOMATION_DEFAULTS: GmbAutomationSettingsInput = {
  status: "AUTOMATION_ENABLED",
  auto_reply_min_rating: 3,
  auto_reply_max_rating: 5,
};

export const GMB_AUTOMATION_STATUSES: readonly GmbAutomationStatus[] = ["AUTOMATION_ENABLED", "AUTOMATION_DISABLED"];

/** Rating bounds the contract documents: integers 1–5, with min <= max (else 422). */
export const GMB_RATING_MIN = 1;
export const GMB_RATING_MAX = 5;

export interface AutomationFormValues {
  enabled: boolean;
  auto_reply_min_rating: number;
  auto_reply_max_rating: number;
}

export function settingsToFormValues(settings: GmbAutomationSettings): AutomationFormValues {
  return {
    enabled: settings.status === "AUTOMATION_ENABLED",
    auto_reply_min_rating: settings.auto_reply_min_rating,
    auto_reply_max_rating: settings.auto_reply_max_rating,
  };
}

/** Always the COMPLETE intended state — every field explicit, never a partial object. */
export function buildAutomationInput(values: AutomationFormValues): GmbAutomationSettingsInput {
  return {
    status: values.enabled ? "AUTOMATION_ENABLED" : "AUTOMATION_DISABLED",
    auto_reply_min_rating: values.auto_reply_min_rating,
    auto_reply_max_rating: values.auto_reply_max_rating,
  };
}

/** True when the payload is exactly the server defaults, i.e. it would be indistinguishable from the
 * accidental reset a bare `{}` causes. */
export function isDefaultAutomation(input: GmbAutomationSettingsInput): boolean {
  return (
    input.status === GMB_AUTOMATION_DEFAULTS.status &&
    input.auto_reply_min_rating === GMB_AUTOMATION_DEFAULTS.auto_reply_min_rating &&
    input.auto_reply_max_rating === GMB_AUTOMATION_DEFAULTS.auto_reply_max_rating
  );
}

export function sameAutomation(a: GmbAutomationSettingsInput, b: GmbAutomationSettingsInput): boolean {
  return (
    a.status === b.status &&
    a.auto_reply_min_rating === b.auto_reply_min_rating &&
    a.auto_reply_max_rating === b.auto_reply_max_rating
  );
}
