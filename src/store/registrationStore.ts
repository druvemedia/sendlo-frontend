import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type RegistrationFlowStep =
  | "start"
  | "verify_otp"
  | "add_missing_identifier"
  | "set_password"
  | "done";

interface RegistrationState {
  registrationId: string | null;
  step: RegistrationFlowStep;
  /** The channel currently awaiting OTP verification. */
  pendingChannel: "email" | "phone" | null;
  /** The identifier value for `pendingChannel`, kept only so the OTP screen can display it. */
  pendingValue: string | null;
  start: (args: { registrationId: string; channel: "email" | "phone"; value: string }) => void;
  setStep: (step: RegistrationFlowStep) => void;
  setPending: (args: { channel: "email" | "phone"; value: string }) => void;
  reset: () => void;
}

/**
 * Never persisted to disk — a registration_id is short-lived (30-minute server TTL) and
 * single-use. sessionStorage survives a page refresh mid-flow without risking a resumed,
 * possibly-expired attempt across browser restarts. See
 * docs/frontend-handbook/07-state-management.md §7.3.
 */
export const useRegistrationStore = create<RegistrationState>()(
  persist(
    (set) => ({
      registrationId: null,
      step: "start",
      pendingChannel: null,
      pendingValue: null,
      start: ({ registrationId, channel, value }) =>
        set({ registrationId, pendingChannel: channel, pendingValue: value, step: "verify_otp" }),
      setStep: (step) => set({ step }),
      setPending: ({ channel, value }) => set({ pendingChannel: channel, pendingValue: value }),
      reset: () => set({ registrationId: null, step: "start", pendingChannel: null, pendingValue: null }),
    }),
    {
      name: "sendlo-registration",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
