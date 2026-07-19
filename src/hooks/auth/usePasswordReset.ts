import { useMutation } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";

// Two-call, unauthenticated forgot/reset pair — deliberately not conflated
// with the authenticated change-password flow (useChangePassword.ts). Guide
// §01 §5.1.
export function useForgotPassword() {
  return useMutation({
    mutationFn: (identifier: string) => authService.forgotPassword(identifier),
    retry: false,
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (payload: { identifier: string; code: string; new_password: string }) =>
      authService.resetPassword(payload),
    retry: false,
  });
}
