"use client";

import { formatDistanceToNow } from "date-fns";
import { Camera, MoreHorizontal } from "lucide-react";
// import { MessageCircle, Star } from "lucide-react"; // re-add alongside the WhatsApp/Google Reviews rows below when built
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useInstagramStatus } from "@/hooks/instagram/useInstagramStatus";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";
import { useDisconnectInstagram } from "@/hooks/instagram/useDisconnectInstagram";

function AccountRow({
  icon,
  iconBg,
  name,
  subtitle,
  statusBadge,
  action,
}: {
  icon: React.ReactNode;
  iconBg: string;
  name: string;
  subtitle: string;
  statusBadge: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: iconBg }}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[13.5px] font-medium">{name}</p>
          {statusBadge}
        </div>
        <p className="truncate text-[12px] text-muted-foreground">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function InstagramRow() {
  const { data: status, isLoading: statusLoading } = useInstagramStatus();
  const { data: accounts } = useInstagramAccounts();
  const connect = useConnectInstagram();
  const disconnect = useDisconnectInstagram();

  if (statusLoading) {
    return <div className="h-16 animate-pulse rounded-xl bg-secondary" />;
  }

  const connected = Boolean(status?.connected);
  const reconnectNeeded = connected && status?.token_valid === false;
  const account = accounts?.find((a) => a.connected);

  const subtitle = !connected
    ? "Not connected"
    : reconnectNeeded
      ? "Your connection has expired"
      : [
          account?.username ? `@${account.username}` : null,
          account?.followers_count != null ? `${account.followers_count.toLocaleString()} followers` : null,
          account?.profile_refreshed_at
            ? `Synced ${formatDistanceToNow(new Date(account.profile_refreshed_at), { addSuffix: true })}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || "Connected";

  const statusBadge = reconnectNeeded ? (
    <Badge variant="destructive">Reconnect needed</Badge>
  ) : connected ? (
    <Badge variant="secondary" className="bg-success/15 text-success">
      Connected
    </Badge>
  ) : null;

  function handleConnect() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  return (
    <AccountRow
      icon={<Camera className="size-4.5" />}
      iconBg="linear-gradient(155deg,#F58529,#DD2A7B,#8134AF)"
      name={account?.account_type ? `Instagram · ${account.account_type.charAt(0)}${account.account_type.slice(1).toLowerCase()}` : "Instagram"}
      subtitle={subtitle}
      statusBadge={statusBadge}
      action={
        connected && !reconnectNeeded ? (
          <Popover>
            <PopoverTrigger render={<Button variant="outline" size="icon" aria-label="Manage Instagram" />}>
              <MoreHorizontal className="size-4" />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-44">
              <button
                onClick={() => account && disconnect.mutate(account.id)}
                disabled={disconnect.isPending || !account}
                className="w-full rounded-md px-2 py-1.5 text-left text-sm text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
              >
                Disconnect
              </button>
            </PopoverContent>
          </Popover>
        ) : (
          <Button size="sm" className="rounded-lg" disabled={connect.isPending} onClick={handleConnect}>
            {reconnectNeeded ? "Reconnect" : "Connect"}
          </Button>
        )
      }
    />
  );
}

export function ConnectedAccountsSection() {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-[15px] font-semibold tracking-tight">Connected Accounts</h2>

      <div className="mt-2 divide-y divide-border">
        <InstagramRow />

        {/* Not built yet — uncomment when WhatsApp connect ships:
        <AccountRow
          icon={<MessageCircle className="size-4.5" />}
          iconBg="#25D366"
          name="WhatsApp"
          subtitle="Not connected yet"
          statusBadge={
            <Badge variant="outline" className="text-muted-foreground">
              Coming Next
            </Badge>
          }
          action={
            <Button variant="outline" size="sm" className="rounded-lg" disabled>
              Connect
            </Button>
          }
        />
        */}

        {/* Not built yet — uncomment when Google Reviews connect ships:
        <AccountRow
          icon={<Star className="size-4.5" />}
          iconBg="linear-gradient(155deg,#4285F4,#34A853)"
          name="Google Reviews"
          subtitle="Not connected yet"
          statusBadge={
            <Badge variant="outline" className="text-muted-foreground">
              Coming Next
            </Badge>
          }
          action={
            <Button variant="outline" size="sm" className="rounded-lg" disabled>
              Connect
            </Button>
          }
        />
        */}
      </div>
    </section>
  );
}
