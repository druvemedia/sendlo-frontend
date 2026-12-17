"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useStoreSession } from "@/hooks/auth/useStoreSession";
import { getDeviceId } from "@/lib/deviceId";

/* Account recovery: a code to the account's email, then one to the mobile number that becomes the sign-in number. */

/** Always succeeds for a valid email, whether or not it has an account: never branch the UI on it. */
export function useRequestRecoveryCode() {
  return useMutation({ retry: false, mutationFn: (email: string) => auth.recoveryRequest({ email }) });
}

export function useVerifyRecoveryCode() {
  return useMutation({
    retry: false,
    mutationFn: (input: { email: string; code: string }) => auth.recoveryVerify(input),
  });
}

export function useRequestRecoveryPhoneCode() {
  return useMutation({
    retry: false,
    mutationFn: (input: { recovery_token: string; phone: string }) => auth.recoveryPhoneRequest(input),
  });
}

export function useVerifyRecoveryPhoneCode() {
  const storeSession = useStoreSession();
  return useMutation({
    retry: false,
    mutationFn: (input: { recovery_token: string; code: string }) =>
      auth.recoveryPhoneVerify({ ...input, device_id: getDeviceId() }),
    onSuccess: (tokens) => storeSession(tokens),
  });
}
