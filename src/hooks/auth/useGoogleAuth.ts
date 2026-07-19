import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";
import { qk } from "@/lib/query-keys";
import { getDeviceId, getDeviceName } from "@/lib/device";

export function useGoogleCallback() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { code: string; redirect_uri?: string }) =>
      authService.googleCallback({ ...payload, device_id: getDeviceId(), device_name: getDeviceName() }),
    retry: false,
    onSuccess: (tokens) => {
      setTokens(tokens);
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.sessions });
    },
  });
}

export function useGoogleUnlink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.googleUnlink,
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.me }),
  });
}
