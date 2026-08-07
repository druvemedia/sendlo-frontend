"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useRegistrationStore } from "@/store/registrationStore";

export function useRegisterVerifyOtp() {
  const registrationId = useRegistrationStore((s) => s.registrationId);
  const setStep = useRegistrationStore((s) => s.setStep);

  return useMutation({
    mutationFn: (input: { channel: "email" | "phone"; code: string }) => {
      if (!registrationId) throw new Error("No registration in progress");
      return auth.registerVerifyOtp({ registration_id: registrationId, ...input });
    },
    onSuccess: (data) => {
      setStep(data.next_step);
    },
  });
}
