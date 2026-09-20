"use client";

import { useEffect } from "react";
import { FileText, Link2, MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ChannelHeader } from "@/components/shared/channel-header";
import { ChannelWorkspaceLayout, type ChannelSection } from "@/components/shared/channel-workspace-layout";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";
import { GoogleGlyph } from "@/components/shared/google-glyph";
import { AccountSwitcher, accountLabel } from "@/components/gmb/account-switcher";
import { ConnectionPanel } from "@/components/gmb/connection-panel";
import { GmbEmptyState, GmbErrorState } from "@/components/gmb/gmb-states";
import { LocationsPanel } from "@/components/gmb/locations-panel";
import { PostsPanel } from "@/components/gmb/posts-panel";
import { ReviewsPanel } from "@/components/gmb/reviews-panel";
import { useGmbParams, type GmbSection } from "@/components/gmb/use-gmb-params";
import { useConnectGmb } from "@/hooks/gmb/useConnectGmb";
import { useGmbAccounts } from "@/hooks/gmb/useGmbAccounts";
import { gmbErrorMessage } from "@/lib/gmbErrors";

/**
 * The `/gmb` workspace: connect Google, pick an account, discover and enable locations. Reuses the
 * console's `ChannelWorkspaceLayout`; all state lives in the URL (`?account=&section=&location=`).
 * Sections: Locations, Reviews, Posts, Connection.
 */
export function GmbWorkspace() {
  const { account, section, buildHref, go } = useGmbParams();
  const query = useGmbAccounts();
  const connect = useConnectGmb();

  const accounts = query.data ?? [];
  const selected =
    accounts.find((a) => a.id === account) ?? accounts.find((a) => a.connected) ?? accounts[0];

  // Keep the URL canonical (?account=…). Nothing is persisted to browser storage.
  useEffect(() => {
    if (selected && account !== selected.id) go({ account: selected.id });
  }, [selected, account, go]);

  if (query.isPending) return <FullScreenSpinner />;
  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
        <GmbErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="mx-auto max-w-[1080px] space-y-3 px-5 py-10 sm:px-7">
        <GmbEmptyState
          icon={MapPin}
          title="Connect your Google Business Profile"
          message="Link the Google account that manages your business locations. Sendlo will then let you reply to reviews and publish posts, always with your approval."
          action={
            <Button size="sm" disabled={connect.isPending} onClick={connect.start}>
              <Link2 className="size-3.5" aria-hidden="true" />
              {connect.isPending ? "Starting…" : "Connect Google"}
            </Button>
          }
        />
        {connect.error != null && <ErrorBanner message={gmbErrorMessage(connect.error)} />}
      </div>
    );
  }

  if (!selected) return <FullScreenSpinner />;

  const header = (
    <ChannelHeader
      avatar={
        <span
          className="flex size-13 items-center justify-center rounded-2xl bg-card shadow-[0_0_0_3px_var(--accent)]"
          aria-hidden
        >
          <GoogleGlyph className="size-6" />
        </span>
      }
      title={
        <AccountSwitcher
          accounts={accounts}
          selectedId={selected.id}
          hrefForAccount={(id) => buildHref({ account: id })}
          onConnect={connect.start}
          connecting={connect.isPending}
        />
      }
      statusBadge={
        selected.connected ? (
          <Badge variant="secondary" className="bg-success/15 text-emerald-800 dark:text-success">
            Connected
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Disconnected
          </Badge>
        )
      }
      subtitle={`Google Business Profile · ${accountLabel(selected)}`}
    />
  );

  const sections: ChannelSection[] = [
    {
      id: "locations",
      label: "Locations",
      icon: MapPin,
      content: <LocationsPanel account={selected} onReconnect={connect.start} />,
    },
    {
      id: "reviews",
      label: "Reviews",
      icon: Star,
      content: <ReviewsPanel account={selected} onReconnect={connect.start} />,
    },
    {
      id: "posts",
      label: "Posts",
      icon: FileText,
      content: <PostsPanel account={selected} onReconnect={connect.start} />,
    },
    {
      id: "connection",
      label: "Connection",
      icon: Link2,
      content: (
        <ConnectionPanel
          accounts={accounts}
          onConnect={connect.start}
          connecting={connect.isPending}
          connectError={connect.error}
        />
      ),
    },
  ];

  return (
    <ChannelWorkspaceLayout
      crumb="Google Business workspace"
      header={header}
      sections={sections}
      navStyle="tabs"
      navLabel="Google Business sections"
      defaultSectionId={section}
      onSectionChange={(id) => go({ section: id as GmbSection })}
    />
  );
}
