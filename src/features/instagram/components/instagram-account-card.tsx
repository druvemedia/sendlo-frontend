"use client";

import { Loader2, RefreshCw, Unlink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { useConnectInstagram, useDisconnectInstagram } from "@/hooks/instagram/useInstagramAccounts";
import { formatDate } from "@/lib/format";
import type { InstagramAccount } from "@/types/instagram";

export function InstagramAccountCard({ account }: { account: InstagramAccount }) {
  const connect = useConnectInstagram();
  const disconnect = useDisconnectInstagram();

  const tokenExpired = account.token_expires_at ? new Date(account.token_expires_at) < new Date() : false;
  const status = !account.connected ? "disconnected" : tokenExpired ? "expiring" : "connected";

  function handleReconnect() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Avatar className="size-11">
              <AvatarFallback>{(account.username ?? "IG")[0].toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <p className="text-sm font-semibold">{account.username ? `@${account.username}` : "Unnamed account"}</p>
              <p className="text-xs text-muted-foreground capitalize">
                {account.account_type?.toLowerCase().replace("_", " ") ?? "Instagram account"}
              </p>
            </div>
          </div>
          <StatusBadge status={status} />
        </div>

        <div className="border-t border-border pt-3 text-xs text-muted-foreground">
          {account.token_expires_at ? (
            <span>Token expires {formatDate(account.token_expires_at)}</span>
          ) : (
            <span>No token expiry reported</span>
          )}
        </div>

        <div className="flex gap-2">
          {status !== "connected" && (
            <Button variant="outline" size="sm" onClick={handleReconnect} disabled={connect.isPending}>
              {connect.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              Reconnect
            </Button>
          )}
          {account.connected && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => disconnect.mutate(account.id)}
              disabled={disconnect.isPending}
            >
              {disconnect.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Unlink className="size-3.5" />}
              Disconnect
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
