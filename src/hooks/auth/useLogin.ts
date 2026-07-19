import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";
import { qk } from "@/lib/query-keys";
import { getDeviceId, getDeviceName } from "@/lib/device";

export function useLogin() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { identifier: string; password: string }) =>
      authService.login({ ...payload, device_id: getDeviceId(), device_name: getDeviceName() }),
    retry: false,
    onSuccess: (tokens) => {
      setTokens(tokens);
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.sessions });
    },
  });
}
