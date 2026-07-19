import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { IdentifierChannel, RegistrationNextStep } from "@/types/auth";

interface RegistrationState {
  registrationId: string | null;
  step: RegistrationNextStep | null;
  name: string;
  email: string | null;
  phone: string | null;
  // Which channel is currently awaiting an OTP (drives the verify-otp screen).
  pendingChannel: IdentifierChannel | null;
  setLocalIdentity: (params: { name: string; email?: string; phone?: string }) => void;
  setServerState: (params: {
    registrationId: string;
    step: RegistrationNextStep;
    pendingChannel?: IdentifierChannel | null;
  }) => void;
  setIdentifier: (channel: IdentifierChannel, value: string) => void;
  reset: () => void;
}

const initial = {
  registrationId: null,
  step: null,
  name: "",
  email: null,
  phone: null,
  pendingChannel: null,
} as const;

// Mirrors the server-side Redis-backed registration FSM (backend guide §01 §2.3).
// A registration_id is meaningless once the account exists and should never be
// confused with real session tokens — kept in a separate store from authStore.
// sessionStorage (not localStorage) so a page refresh mid-registration survives,
// but the in-progress signup doesn't linger indefinitely like a real session would.
export const useRegistrationStore = create<RegistrationState>()(
  persist(
    (set) => ({
      ...initial,
      setLocalIdentity: ({ name, email, phone }) =>
        set({
          name,
          email: email ?? null,
          phone: phone ?? null,
          pendingChannel: email ? "email" : "phone",
        }),
      setServerState: ({ registrationId, step, pendingChannel }) =>
        set((s) => ({
          registrationId,
          step,
          pendingChannel: pendingChannel !== undefined ? pendingChannel : s.pendingChannel,
        })),
      setIdentifier: (channel, value) =>
        set(channel === "email" ? { email: value } : { phone: value }),
      reset: () => set(initial),
    }),
    {
      name: "sendlo-registration",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
