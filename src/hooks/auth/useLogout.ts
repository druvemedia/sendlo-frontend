import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";

// Not a useMutation — logout must clear local state and redirect even if the
// network call fails (the endpoint is idempotent server-side anyway; guide
// §01 §7), so failures are swallowed rather than surfaced.
export function useLogout() {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const queryClient = useQueryClient();

  return async function handleLogout() {
    try {
      await authService.logout();
    } catch {
      // best-effort — proceed with local logout regardless
    }
    logout();
    queryClient.clear();
    router.push("/login");
  };
}
