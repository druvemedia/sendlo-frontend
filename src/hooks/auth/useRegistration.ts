import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";
import { useRegistrationStore } from "@/store/registration.store";
import { qk } from "@/lib/query-keys";
import { getDeviceId, getDeviceName } from "@/lib/device";
import type { IdentifierChannel } from "@/types/auth";

// One file for the whole registration state machine (start → verify-otp →
// add-missing-identifier → set-password) — these five calls only ever make
// sense together, driven by the single `registrationStore` FSM. Guide §01 §2.

export function useRegisterStart() {
  const setServerState = useRegistrationStore((s) => s.setServerState);
  return useMutation({
    mutationFn: authService.registerStart,
    retry: false,
    onSuccess: (res) => setServerState({ registrationId: res.registration_id, step: res.next_step }),
  });
}

export function useRegisterResendOtp() {
  return useMutation({
    mutationFn: (payload: { registration_id: string; channel: IdentifierChannel }) =>
      authService.registerResendOtp(payload),
    retry: false,
  });
}

export function useRegisterVerifyOtp() {
  const setServerState = useRegistrationStore((s) => s.setServerState);
  return useMutation({
    mutationFn: authService.registerVerifyOtp,
    retry: false,
    onSuccess: (res) => setServerState({ registrationId: res.registration_id, step: res.next_step }),
  });
}

export function useRegisterAddIdentifier() {
  return useMutation({
    mutationFn: authService.registerAddIdentifier,
    retry: false,
  });
}

export function useRegisterSetPassword() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const resetRegistration = useRegistrationStore((s) => s.reset);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { registration_id: string; password: string }) =>
      authService.registerSetPassword({
        ...payload,
        device_id: getDeviceId(),
        device_name: getDeviceName(),
      }),
    retry: false,
    onSuccess: (tokens) => {
      setTokens(tokens);
      resetRegistration();
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.sessions });
    },
  });
}
