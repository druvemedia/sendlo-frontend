"use client";

import { useSearchParams } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Home, Zap, FileText, Images } from "lucide-react";
// import { MessageSquare, Mail, History, Settings } from "lucide-react"; // re-add alongside Comments/Messages/Activity/Settings below when built
import { Badge } from "@/components/ui/badge";
import { ChannelHeader } from "@/components/shared/channel-header";
import { InstagramGlyph } from "@/components/shared/instagram-glyph";
import { ChannelWorkspaceLayout, ChannelSection } from "@/components/shared/channel-workspace-layout";
import { StatusPill } from "@/components/shared/status-pill";
import { AccountSwitcher } from "@/components/instagram/account-switcher";
import { PerformancePanel } from "@/components/instagram/home/performance-panel";
import { AutoRepliesList } from "@/components/instagram/auto-replies/auto-replies-list";
// Not built/redesign pending — commented out for now:
// import { CommentsPanel } from "@/components/instagram/comments/comments-panel";
// import { MessagesPanel } from "@/components/instagram/messages/messages-panel";
// import { ActivityPanel } from "@/components/instagram/activity/activity-panel";
// Redundant with the header's "Reconnect"/"Disconnect"/"Refresh profile" actions menu above —
// commented out rather than deleted in case Instagram-specific settings grow beyond that later:
// import { SettingsPanel } from "@/components/instagram/settings/settings-panel";
import { TemplateLibrary } from "@/components/instagram/templates/template-library";
import { MediaLibraryPanel } from "@/components/instagram/media/media-library-panel";
import { useSelectedInstagramAccount } from "@/hooks/instagram/useSelectedInstagramAccount";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";
import { useDisconnectInstagram } from "@/hooks/instagram/useDisconnectInstagram";
import { useRefreshProfile } from "@/hooks/instagram/useRefreshProfile";

const SECTION_IDS = ["home", "autoreplies", "media", "templates"];

export function InstagramWorkspace() {
  const searchParams = useSearchParams();
  const requestedSection = searchParams.get("section");
  const defaultSectionId = requestedSection && SECTION_IDS.includes(requestedSection) ? requestedSection : undefined;

  const { account, connectedAccounts, select, isLoading: accountsLoading } = useSelectedInstagramAccount();
  const { data: automations } = useAutomations();
  const connect = useConnectInstagram();
  const disconnect = useDisconnectInstagram();
  const refreshProfile = useRefreshProfile();

  const connected = connectedAccounts.length > 0;
  // Per-account, not a single global signal — a creator can have one account mid-reconnect while
  // another is perfectly healthy.
  const needsReconnect = Boolean(account?.token_expires_at && new Date(account.token_expires_at) < new Date());
  const accountAutomations = automations?.filter((a) => a.instagram_account_id === account?.id) ?? [];
  const activeCount = accountAutomations.filter((a) => a.enabled).length;

  function handleConnect() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  const statusBadge = needsReconnect ? (
    <Badge variant="destructive">Reconnect needed</Badge>
  ) : connected ? (
    <Badge variant="secondary" className="bg-success/15 text-success">
      Connected
    </Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      Not connected
    </Badge>
  );

  const header = (
    <ChannelHeader
      avatar={
        account?.profile_picture_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={account.profile_picture_url}
            alt=""
            className="size-13 rounded-2xl object-cover shadow-[0_0_0_3px_var(--accent)]"
          />
        ) : (
          <span
            className="flex size-13 items-center justify-center rounded-2xl text-white shadow-[0_0_0_3px_var(--accent)]"
            style={{ background: "linear-gradient(155deg,#F58529,#DD2A7B,#8134AF)" }}
          >
            <InstagramGlyph className="size-6" />
          </span>
        )
      }
      title={
        connectedAccounts.length > 0 ? (
          <AccountSwitcher
            accounts={connectedAccounts}
            selected={account}
            onSelect={select}
            onConnectAnother={handleConnect}
            connectPending={connect.isPending}
          />
        ) : (
          "Instagram"
        )
      }
      statusBadge={statusBadge}
      subtitle={account?.account_type ? `${account.account_type.charAt(0)}${account.account_type.slice(1).toLowerCase()} account` : undefined}
      stats={
        connected
          ? [
              { label: "Followers", value: account?.followers_count != null ? account.followers_count.toLocaleString() : "—" },
              { label: "Posts", value: account?.media_count != null ? account.media_count.toLocaleString() : "—" },
              { label: "Active Replies", value: String(activeCount) },
              {
                label: "Connected since",
                value: account?.created_at ? formatDistanceToNow(new Date(account.created_at), { addSuffix: true }) : "—",
                compact: true,
              },
            ]
          : undefined
      }
      primaryAction={!connected && !accountsLoading ? { label: "Connect Instagram", onClick: handleConnect, pending: connect.isPending } : undefined}
      actions={
        connected
          ? [
              { label: "Refresh profile", onClick: () => account && refreshProfile.mutate(account.id), disabled: !account || refreshProfile.isPending },
              { label: needsReconnect ? "Reconnect" : "Re-authorize", onClick: handleConnect, disabled: connect.isPending },
              { label: "Disconnect", onClick: () => account && disconnect.mutate(account.id), destructive: true, disabled: !account || disconnect.isPending },
            ]
          : []
      }
    />
  );

  const pills = connected ? (
    <>
      <StatusPill icon={<span>{needsReconnect ? "🔴" : "🟢"}</span>} tone={needsReconnect ? "destructive" : "success"}>
        {needsReconnect ? "Needs Reconnect" : "Healthy"}
      </StatusPill>
      {account?.profile_refreshed_at && (
        <StatusPill icon={<span>🕒</span>}>
          Synced {formatDistanceToNow(new Date(account.profile_refreshed_at), { addSuffix: true })}
        </StatusPill>
      )}
    </>
  ) : undefined;

  const sections: ChannelSection[] = [
    {
      id: "home",
      label: "Home",
      icon: Home,
      content: (
        <PerformancePanel
          account={account}
          automations={accountAutomations}
          onConnectAnother={handleConnect}
          connectPending={connect.isPending}
        />
      ),
    },
    // Not built/redesign pending — uncomment alongside their imports above when ready:
    // { id: "comments", label: "Comments", icon: MessageSquare, content: <CommentsPanel /> },
    // { id: "messages", label: "Messages", icon: Mail, content: <MessagesPanel /> },
    {
      id: "autoreplies",
      label: "Auto Replies",
      icon: Zap,
      content: <AutoRepliesList automations={accountAutomations} />,
    },
    {
      id: "media",
      label: "Media",
      icon: Images,
      content: <MediaLibraryPanel accountId={account?.id} />,
    },
    // Not built yet — uncomment alongside ActivityPanel's import above:
    // { id: "activity", label: "Activity", icon: History, content: <ActivityPanel account={account} /> },
    // Redundant with the header's actions menu (Reconnect/Disconnect/Refresh profile) — see import note above:
    // {
    //   id: "settings",
    //   label: "Settings",
    //   icon: Settings,
    //   content: (
    //     <SettingsPanel
    //       account={account}
    //       onReconnect={handleConnect}
    //       reconnectPending={connect.isPending}
    //       onDisconnect={(id) => disconnect.mutate(id)}
    //       disconnectPending={disconnect.isPending}
    //       onRefresh={(id) => refreshProfile.mutate(id)}
    //       refreshPending={refreshProfile.isPending}
    //     />
    //   ),
    // },
    { id: "templates", label: "Templates", icon: FileText, content: <TemplateLibrary /> },
  ];

  return (
    <ChannelWorkspaceLayout
      crumb="Instagram workspace"
      header={header}
      pills={pills}
      sections={sections}
      defaultSectionId={defaultSectionId}
      navStyle="tabs"
    />
  );
}
