import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { instagramService } from "@/services/instagram.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";

// POST /accounts/{id}/refresh-profile — re-fetches profile fields only
// (picture, followers, bio, etc.), never the access token itself. An explicit
// "Refresh" button; the same data also refreshes automatically every 24h.
export function useRefreshProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => instagramService.refreshProfile(accountId),
    onSuccess: (updated) => {
      qc.setQueryData(qk.instagramAccounts, (accounts: (typeof updated)[] | undefined) =>
        accounts?.map((a) => (a.id === updated.id ? updated : a))
      );
      toast.success("Profile refreshed");
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 404) {
        toast.error("That account no longer exists");
      } else {
        toast.error("Couldn't refresh profile. Try again.");
      }
    },
  });
}
