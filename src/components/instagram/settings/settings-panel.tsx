"use client";

import { Button } from "@/components/ui/button";
import { InstagramAccount } from "@/types/instagram";
import { cn } from "@/lib/utils";

function Row({ label, desc, action, last }: { label: string; desc: string; action: React.ReactNode; last?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 py-3", !last && "border-b border-border")}>
      <div>
        <p className="text-[13.5px] font-medium">{label}</p>
        <p className="text-[12px] text-muted-foreground">{desc}</p>
      </div>
      {action}
    </div>
  );
}

interface SettingsPanelProps {
  account?: InstagramAccount;
  onReconnect: () => void;
  reconnectPending?: boolean;
  onDisconnect: (accountId: string) => void;
  disconnectPending?: boolean;
  onRefresh: (accountId: string) => void;
  refreshPending?: boolean;
}

export function SettingsPanel({
  account,
  onReconnect,
  reconnectPending,
  onDisconnect,
  disconnectPending,
  onRefresh,
  refreshPending,
}: SettingsPanelProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Connection</p>
      <Row
        label="Reconnect"
        desc="Refresh your connection if permissions ever look off."
        action={
          <Button variant="outline" size="sm" disabled={reconnectPending} onClick={onReconnect}>
            Reconnect
          </Button>
        }
      />
      <Row
        label="Disconnect account"
        desc="Auto Replies on this account will stop immediately."
        last
        action={
          <Button
            variant="destructive"
            size="sm"
            disabled={disconnectPending || !account}
            onClick={() => account && onDisconnect(account.id)}
          >
            Disconnect
          </Button>
        }
      />

      <p className="mb-1 mt-5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Synchronization
      </p>
      <Row
        label="Refresh profile"
        desc="Pull the latest followers/posts count from Instagram."
        last
        action={
          <Button variant="outline" size="sm" disabled={refreshPending || !account} onClick={() => account && onRefresh(account.id)}>
            Sync now
          </Button>
        }
      />
    </div>
  );
}
