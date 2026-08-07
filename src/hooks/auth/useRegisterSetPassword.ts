"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { useRegistrationStore } from "@/store/registrationStore";
import { tokenStorage } from "@/lib/tokenStorage";

export function useRegisterSetPassword() {
  const registrationId = useRegistrationStore((s) => s.registrationId);
  const setTokens = useAuthStore((s) => s.setTokens);

  return useMutation({
    mutationFn: (input: { password: string }) => {
      if (!registrationId) throw new Error("No registration in progress");
      return auth.registerSetPassword({ registration_id: registrationId, password: input.password });
    },
    onSuccess: (tokens) => {
      setTokens(tokens);
      tokenStorage.write(tokens.refresh_token, true);
      // Deliberately NOT calling registrationStore.reset() here — the calling page navigates
      // away first, then resets, to avoid a race with the (auth)/register RegisterLayout's
      // step-guard redirect (which would otherwise fire on the registrationId->null transition).
    },
  });
}
