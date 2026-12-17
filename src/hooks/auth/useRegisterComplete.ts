"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useRegistrationStore } from "@/store/registrationStore";
import { useStoreSession } from "@/hooks/auth/useStoreSession";
import { getDeviceId } from "@/lib/deviceId";

export function useRegisterComplete() {
  const registrationId = useRegistrationStore((s) => s.registrationId);
  const storeSession = useStoreSession();

  return useMutation({
    retry: false,
    mutationFn: () => {
      if (!registrationId) throw new Error("No registration in progress");
      return auth.registerComplete({ registration_id: registrationId, device_id: getDeviceId() });
    },
    // Deliberately NOT calling registrationStore.reset() here — the calling page navigates
    // away first, then resets, to avoid a race with the (auth)/register RegisterLayout's
    // step-guard redirect (which would otherwise fire on the registrationId->null transition).
    onSuccess: (tokens) => storeSession(tokens),
  });
}
