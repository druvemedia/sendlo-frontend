"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useStoreSession } from "@/hooks/auth/useStoreSession";
import { getDeviceId } from "@/lib/deviceId";
import { qk } from "@/lib/queryKeys";

/** Sends a code to any valid number, whether or not it has an account yet. */
export function useRequestPhoneCode() {
  return useMutation({ retry: false, mutationFn: (phone: string) => auth.phoneStart({ phone }) });
}

/** Signs in, or creates the account when the number is new. Resolves with where to go next. */
export function useVerifyPhoneCode() {
  const storeSession = useStoreSession();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async ({ phone, code, remember }: { phone: string; code: string; remember: boolean }) => {
      await storeSession(await auth.phoneVerify({ phone, code, device_id: getDeviceId() }), remember);
      try {
        const me = await queryClient.fetchQuery({ queryKey: qk.me, queryFn: auth.getMe });
        return me.onboarding_required ? "/welcome" : "/dashboard";
      } catch {
        return "/dashboard"; // signed in all the same; ProtectedLayout checks again
      }
    },
  });
}
