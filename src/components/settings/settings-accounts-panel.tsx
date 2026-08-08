"use client";

import Link from "next/link";
import { MessageCircle, Star, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InstagramGlyph } from "@/components/shared/instagram-glyph";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";
import { useDisconnectInstagram } from "@/hooks/instagram/useDisconnectInstagram";

export function SettingsAccountsPanel() {
  const { data: accounts, isLoading } = useInstagramAccounts();
  const connect = useConnectInstagram();
  const disconnect = useDisconnectInstagram();
  const connectedAccounts = accounts?.filter((a) => a.connected) ?? [];

  function handleConnect() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  function handleDisconnectAll() {
    if (!window.confirm(`Disconnect all ${connectedAccounts.length} Instagram account(s)? Auto Replies on them will stop immediately.`)) return;
    connectedAccounts.forEach((a) => disconnect.mutate(a.id));
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Connected Accounts</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Channels linked to Sendlo.</p>

      <div className="mt-4">
        {isLoading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : connectedAccounts.length === 0 ? (
          <p className="text-[12.5px] text-muted-foreground">No Instagram accounts connected yet.</p>
        ) : (
          <div className="space-y-2.5">
            {connectedAccounts.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                {a.profile_picture_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.profile_picture_url} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                ) : (
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ background: "linear-gradient(155deg,#F58529,#DD2A7B,#8134AF)" }}
                  >
                    <InstagramGlyph className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">@{a.username}</p>
                  <p className="truncate text-[11.5px] text-muted-foreground">
                    {a.followers_count != null ? `${a.followers_count.toLocaleString()} followers · ` : ""}
                    {a.account_type ? `${a.account_type.charAt(0)}${a.account_type.slice(1).toLowerCase()} account` : "Connected"}
                  </p>
                </div>
                <span className="rounded-full bg-success/15 px-2.5 py-1 text-[10.5px] font-semibold text-success">Connected</span>
                <Link href="/instagram?section=settings" className="text-[12px] font-semibold text-primary hover:underline">
                  Manage →
                </Link>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleConnect}
          disabled={connect.isPending}
          className="mt-3 text-[12.5px] font-semibold text-primary hover:underline disabled:opacity-60"
        >
          {connect.isPending ? "Connecting…" : "+ Connect another Instagram account"}
        </button>
      </div>

      <div className="mt-5 space-y-2.5">
        <div className="flex items-center gap-3 rounded-xl border border-border p-3 opacity-55">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <MessageCircle className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">WhatsApp</p>
            <p className="text-[11.5px] text-muted-foreground">Not connected</p>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground">Coming Soon</span>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border p-3 opacity-55">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Star className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">Google Reviews</p>
            <p className="text-[11.5px] text-muted-foreground">Not connected</p>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground">Coming Soon</span>
        </div>
      </div>

      {connectedAccounts.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={handleDisconnectAll}>
            Disconnect all Instagram accounts
          </Button>
        </div>
      )}
    </div>
  );
}
