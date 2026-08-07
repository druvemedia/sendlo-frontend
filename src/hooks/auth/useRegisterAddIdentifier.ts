"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useRegistrationStore } from "@/store/registrationStore";

export function useRegisterAddIdentifier() {
  const registrationId = useRegistrationStore((s) => s.registrationId);
  const setPending = useRegistrationStore((s) => s.setPending);
  const setStep = useRegistrationStore((s) => s.setStep);

  return useMutation({
    mutationFn: (input: { email?: string; phone?: string }) => {
      if (!registrationId) throw new Error("No registration in progress");
      return auth.registerAddIdentifier({ registration_id: registrationId, ...input });
    },
    onSuccess: (_data, variables) => {
      const channel: "email" | "phone" = variables.email ? "email" : "phone";
      const value = variables.email ?? variables.phone ?? "";
      setPending({ channel, value });
      setStep("verify_otp");
    },
  });
}
