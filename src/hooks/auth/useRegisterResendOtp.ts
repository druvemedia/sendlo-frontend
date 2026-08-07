"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useRegistrationStore } from "@/store/registrationStore";

export function useRegisterResendOtp() {
  const registrationId = useRegistrationStore((s) => s.registrationId);

  return useMutation({
    mutationFn: (channel: "email" | "phone") => {
      if (!registrationId) throw new Error("No registration in progress");
      return auth.registerResendOtp({ registration_id: registrationId, channel });
    },
  });
}
