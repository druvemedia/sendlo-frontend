"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useRegistrationStore } from "@/store/registrationStore";

export function useRegisterAddEmail() {
  const registrationId = useRegistrationStore((s) => s.registrationId);
  const setPending = useRegistrationStore((s) => s.setPending);
  const setStep = useRegistrationStore((s) => s.setStep);

  return useMutation({
    mutationFn: (email: string) => {
      if (!registrationId) throw new Error("No registration in progress");
      return auth.registerAddIdentifier({ registration_id: registrationId, email });
    },
    onSuccess: (_data, email) => {
      setPending({ channel: "email", value: email });
      setStep("verify_otp");
    },
  });
}
