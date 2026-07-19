import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { qk } from "@/lib/query-keys";

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { current_password: string; new_password: string }) =>
      authService.changePassword(payload),
    retry: false,
    // Other devices are revoked server-side as a side effect of this call —
    // guide §01 §5.2. The caller's own session survives, so no token/logout
    // handling needed here, just refresh the sessions list.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.sessions }),
  });
}
