"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useStoreSession } from "@/hooks/auth/useStoreSession";
import { getDeviceId } from "@/lib/deviceId";

/** Always succeeds for a valid number, whether or not it has an account: never branch the UI on it. */
export function useRequestLoginCode() {
  return useMutation({ retry: false, mutationFn: (phone: string) => auth.loginRequestCode({ phone }) });
}

export function useVerifyLoginCode() {
  const storeSession = useStoreSession();
  return useMutation({
    retry: false,
    mutationFn: ({ phone, code }: { phone: string; code: string; remember: boolean }) =>
      auth.loginVerifyCode({ phone, code, device_id: getDeviceId() }),
    onSuccess: (tokens, { remember }) => storeSession(tokens, remember),
  });
}
