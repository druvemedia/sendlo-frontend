"use client";

import { useEffect, useState } from "react";
import { useInstagramAccounts } from "./useInstagramAccounts";

const STORAGE_KEY = "sendlo_active_instagram_account";

/** A creator can have more than one connected Instagram account (billing plans carry a real
 * `connected_accounts` limit) — this is the single source of truth for "which one is the
 * workspace currently showing," shared across the workspace header, Activity, Settings, and the
 * Auto Reply create flow, instead of each independently grabbing the first connected account. */
export function useSelectedInstagramAccount() {
  const { data: accounts, isLoading } = useInstagramAccounts();
  const connectedAccounts = accounts?.filter((a) => a.connected) ?? [];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    setSelectedId(window.localStorage.getItem(STORAGE_KEY));
  }, []);

  const account = connectedAccounts.find((a) => a.id === selectedId) ?? connectedAccounts[0];

  function select(accountId: string) {
    setSelectedId(accountId);
    window.localStorage.setItem(STORAGE_KEY, accountId);
  }

  return { account, connectedAccounts, select, isLoading };
}
