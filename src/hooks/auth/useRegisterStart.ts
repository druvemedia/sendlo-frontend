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
      start({ registrationId: data.registration_id, channel: "phone", value: variables.phone });
    },
  });
}
