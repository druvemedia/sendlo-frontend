import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { instagramService } from "@/services/instagram.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";
import { ApiError } from "@/lib/api/envelope";

export function useInstagramAccounts() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.instagramAccounts,
    queryFn: instagramService.listAccounts,
    staleTime: 30 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}

// POST /oauth/connect requires a full-page browser redirect to Meta's own
// OAuth dialog — it cannot be done via background fetch (guide §02). The
// caller is responsible for `window.location.href = authorization_url`.
export function useConnectInstagram() {
  return useMutation({
    mutationFn: instagramService.connect,
    retry: false,
    onError: () => toast.error("Couldn't start the Instagram connection. Try again."),
  });
}

export function useDisconnectInstagram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => instagramService.disconnect(accountId),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.instagramStatus });
      queryClient.invalidateQueries({ queryKey: qk.instagramAccounts });
      toast.success("Instagram account disconnected");
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 404) {
        toast.error("That account no longer exists");
      } else {
        toast.error("Couldn't disconnect this account");
      }
    },
  });
}
