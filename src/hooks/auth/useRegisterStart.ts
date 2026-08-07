"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useRegistrationStore } from "@/store/registrationStore";
import { RegisterStartInput } from "@/types/auth";

export function useRegisterStart() {
  const start = useRegistrationStore((s) => s.start);

  return useMutation({
    mutationFn: (input: RegisterStartInput) => auth.registerStart(input),
    onSuccess: (data, variables) => {
      const channel: "email" | "phone" = variables.email ? "email" : "phone";
      const value = variables.email ?? variables.phone ?? "";
      start({ registrationId: data.registration_id, channel, value });
    },
  });
}
