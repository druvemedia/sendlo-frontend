import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { qk } from "@/lib/query-keys";

// Email and phone change are structurally identical start/verify pairs —
// grouped in one file for that reason. Guide §01 §11.
export function useChangeEmailStart() {
  return useMutation({
    mutationFn: (newEmail: string) => authService.changeEmailStart(newEmail),
    retry: false,
  });
}

export function useChangeEmailVerify() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => authService.changeEmailVerify(code),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.me }),
  });
}

export function useChangePhoneStart() {
  return useMutation({
    mutationFn: (newPhone: string) => authService.changePhoneStart(newPhone),
    retry: false,
  });
}

export function useChangePhoneVerify() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => authService.changePhoneVerify(code),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.me }),
  });
}
