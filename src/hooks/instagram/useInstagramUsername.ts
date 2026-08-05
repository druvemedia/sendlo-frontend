import { useMemo } from "react";
import type { InstagramAccount } from "@/types/instagram";

// Builds an accountId -> username lookup once per accounts list, instead of
// each caller re-scanning the array with .find() per automation row.
export function useInstagramUsernameMap(
  accounts: InstagramAccount[] | undefined
): Map<string, string | undefined> {
  return useMemo(() => {
    const map = new Map<string, string | undefined>();
    accounts?.forEach((a) => map.set(a.id, a.username ?? undefined));
    return map;
  }, [accounts]);
}
