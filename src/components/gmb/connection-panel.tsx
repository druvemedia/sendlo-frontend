"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { accountLabel } from "@/components/gmb/account-switcher";
import { formatDateTime } from "@/components/gmb/format";
import { useDisconnectGmbAccount } from "@/hooks/gmb/useGmbAccounts";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type { GmbAccount } from "@/types/gmb";

/**
 * Connected Google accounts. Disconnected accounts stay listed (the API flags them `connected: false`
 * rather than deleting them) with a Reconnect action. Never renders token data — `token_expires_at`
 * is informational only (contract §6) and `google_user_id` is an opaque id, so neither is shown.
 */
export function ConnectionPanel({
  accounts,
  onConnect,
  connecting,
  connectError,
}: {
  accounts: GmbAccount[];
  onConnect: () => void;
  connecting: boolean;
  connectError: unknown;
}) {
  const disconnect = useDisconnectGmbAccount();
  const [confirming, setConfirming] = useState<GmbAccount | null>(null);

  function confirmDisconnect() {
    if (!confirming) return;
    disconnect.mutate(confirming.id, { onSuccess: () => setConfirming(null) });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Connected Google accounts</h2>
          <p className="text-xs text-muted-foreground">Sendlo manages your business profile through these accounts.</p>
        </div>
        <Button variant="outline" size="sm" disabled={connecting} onClick={onConnect}>
          {connecting ? "Starting…" : "Connect another account"}
        </Button>
      </div>

      {connectError != null && <ErrorBanner message={gmbErrorMessage(connectError)} />}

      <ul className="divide-y divide-border rounded-2xl border border-border">
        {accounts.map((a) => {
          const since = formatDateTime(a.created_at);
          return (
            <li key={a.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="truncate">{accountLabel(a)}</span>
                  {a.connected ? (
                    <Badge variant="secondary" className="bg-success/15 text-emerald-800 dark:text-success">
                      Connected
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      Disconnected
                    </Badge>
                  )}
                </p>
                {since && <p className="mt-0.5 text-xs text-muted-foreground">Linked {since}</p>}
              </div>
              {a.connected ? (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Disconnect ${accountLabel(a)}`}
                  onClick={() => {
                    disconnect.reset();
                    setConfirming(a);
                  }}
                >
                  Disconnect
                </Button>
              ) : (
                <Button size="sm" aria-label={`Reconnect ${accountLabel(a)}`} disabled={connecting} onClick={onConnect}>
                  Reconnect
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !disconnect.isPending) setConfirming(null);
        }}
        title="Disconnect this Google account?"
        description={
          <>
            Sendlo will stop accessing {confirming ? accountLabel(confirming) : "this account"}. You can reconnect it
            at any time.
          </>
        }
        confirmLabel="Disconnect"
        destructive
        loading={disconnect.isPending}
        onConfirm={confirmDisconnect}
      >
        {disconnect.error && <ErrorBanner message={gmbErrorMessage(disconnect.error)} />}
      </ConfirmDialog>
    </div>
  );
}
