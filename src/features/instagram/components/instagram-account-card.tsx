"use client";

import Link from "next/link";
import { Images, Loader2, MoreHorizontal, RefreshCw, Unlink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/shared/status-badge";
import { useConnectInstagram, useDisconnectInstagram } from "@/hooks/instagram/useInstagramAccounts";
import { useRefreshProfile } from "@/hooks/instagram/useRefreshProfile";
import { formatNumber } from "@/lib/format";
import type { InstagramAccount } from "@/types/instagram";

export function InstagramAccountCard({ account }: { account: InstagramAccount }) {
  const connect = useConnectInstagram();
  const disconnect = useDisconnectInstagram();
  const refreshProfile = useRefreshProfile();

  const tokenExpired = account.token_expires_at ? new Date(account.token_expires_at) < new Date() : false;
  const needsReconnect = !account.connected || tokenExpired;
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
              {account.profile_picture_url && (
                <AvatarImage src={account.profile_picture_url} alt={account.username ?? "Instagram account"} />
              )}
              <AvatarFallback>{(account.username ?? "IG")[0].toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <p className="text-sm font-semibold">
                {account.name || (account.username ? `@${account.username}` : "Unnamed account")}
              </p>
              <p className="text-xs text-muted-foreground capitalize">
                {account.username ? `@${account.username} · ` : ""}
                {account.account_type?.toLowerCase().replace("_", " ") ?? "Instagram account"}
              </p>
            </div>
          </div>
          <StatusBadge status={status} />
        </div>

        {(account.followers_count !== null || account.media_count !== null) && (
          <div className="flex gap-4 text-xs text-muted-foreground">
            {account.followers_count !== null && (
              <span>
                <span className="font-medium text-foreground">{formatNumber(account.followers_count)}</span> followers
              </span>
            )}
            {account.media_count !== null && (
              <span>
                <span className="font-medium text-foreground">{formatNumber(account.media_count)}</span> posts
              </span>
            )}
          </div>
        )}

        {needsReconnect && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            {account.connected ? "Connection expired — reconnect to keep automations running." : "Not connected."}
          </p>
        )}

        <div className="flex items-center gap-2 border-t border-border pt-3">
          {needsReconnect ? (
            <Button variant="outline" size="sm" onClick={handleReconnect} disabled={connect.isPending} className="flex-1">
              {connect.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              Reconnect
            </Button>
          ) : (
            <Button variant="outline" size="sm" render={<Link href={`/dashboard/instagram-accounts/${account.id}/media`} />} className="flex-1">
              <Images className="size-3.5" />
              Media library
            </Button>
          )}

          {account.connected && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => refreshProfile.mutate(account.id)} disabled={refreshProfile.isPending}>
                  <RefreshCw className="size-4" />
                  Refresh profile
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => disconnect.mutate(account.id)} disabled={disconnect.isPending}>
                  <Unlink className="size-4" />
                  Disconnect
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
