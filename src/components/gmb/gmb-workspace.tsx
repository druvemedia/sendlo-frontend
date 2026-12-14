"use client";

import { useEffect } from "react";
import { CalendarClock, ClipboardCheck, FileText, ImageIcon, Link2, ListChecks, MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ChannelHeader } from "@/components/shared/channel-header";
import { ChannelWorkspaceLayout, type ChannelSection } from "@/components/shared/channel-workspace-layout";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";
import { GoogleGlyph } from "@/components/shared/google-glyph";
import { AccountSwitcher, accountLabel } from "@/components/gmb/account-switcher";
import { ActionCenterPanel } from "@/components/gmb/action-center";
import { AuditPanel } from "@/components/gmb/audit-panel";
import { ConnectionPanel } from "@/components/gmb/connection-panel";
import { GmbEmptyState, GmbErrorState } from "@/components/gmb/gmb-states";
import { GmbLocationSwitcher } from "@/components/gmb/location-switcher";
import { LocationsPanel } from "@/components/gmb/locations-panel";
import { PhotosPanel } from "@/components/gmb/photos-panel";
import { PostSeriesPanel } from "@/components/gmb/post-series-panel";
import { PostsPanel } from "@/components/gmb/posts-panel";
import { ReviewsPanel } from "@/components/gmb/reviews-panel";
import { useActiveGmbLocation } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams, type GmbSection } from "@/components/gmb/use-gmb-params";
import { useConnectGmb } from "@/hooks/gmb/useConnectGmb";
import { useGmbAccounts } from "@/hooks/gmb/useGmbAccounts";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { locationTitle } from "@/lib/gmbLocation";

/**
 * The `/gmb` workspace: connect Google, pick an account, discover and enable locations. Reuses the
 * console's `ChannelWorkspaceLayout`; state lives in the URL (`?account=&section=&location=`).
 * Sections: Locations, Reviews, Posts, Post series, Photos, Deep audit, Action Center, Connection.
 *
 * The mental model is Google account → ONE active location → Reviews / Posts / location settings. The
 * active location is resolved once (`useActiveGmbLocation`), shown in the header, switched from the
 * header, and handed to every location-scoped section — no section asks the user to pick one itself.
 */
export function GmbWorkspace() {
  const { account, section, buildHref, go } = useGmbParams();
  const query = useGmbAccounts();
  const connect = useConnectGmb();

  const accounts = query.data ?? [];
  const selected =
    accounts.find((a) => a.id === account) ?? accounts.find((a) => a.connected) ?? accounts[0];

  // Keep the URL canonical (?account=…). The active location is resolved and canonicalised next, by
  // `useActiveGmbLocation`, once the account in the URL is the selected one.
  useEffect(() => {
    if (selected && account !== selected.id) go({ account: selected.id });
  }, [selected, account, go]);

  const activeLocation = useActiveGmbLocation(selected);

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

  const ready = activeLocation.status === "ready" ? activeLocation : null;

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
        ready ? (
          <GmbLocationSwitcher locations={ready.locations} activeId={ready.active.id} onSelect={activeLocation.select} />
        ) : (
          "Google Business Profile"
        )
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
      subtitle={
        <span className="flex flex-wrap items-center gap-x-1">
          <span>Google account ·</span>
          {accounts.length > 1 ? (
            <AccountSwitcher
              compact
              accounts={accounts}
              selectedId={selected.id}
              hrefForAccount={(id) => buildHref({ account: id })}
              onConnect={connect.start}
              connecting={connect.isPending}
            />
          ) : (
            <span>{accountLabel(selected)}</span>
          )}
        </span>
      }
    />
  );

  const sections: ChannelSection[] = [
    {
      id: "locations",
      label: "Locations",
      icon: MapPin,
      content: (
        <LocationsPanel
          account={selected}
          activeLocationId={ready?.active.id}
          onReconnect={connect.start}
        />
      ),
    },
    {
      id: "reviews",
      label: "Reviews",
      icon: Star,
      content: <ReviewsPanel account={selected} activeLocation={activeLocation} onReconnect={connect.start} />,
    },
    {
      id: "posts",
      label: "Posts",
      icon: FileText,
      content: <PostsPanel account={selected} activeLocation={activeLocation} onReconnect={connect.start} />,
    },
    {
      id: "post-series",
      label: "Post series",
      icon: CalendarClock,
      content: <PostSeriesPanel account={selected} activeLocation={activeLocation} onReconnect={connect.start} />,
    },
    {
      id: "photos",
      label: "Photos",
      icon: ImageIcon,
      content: <PhotosPanel account={selected} activeLocation={activeLocation} onReconnect={connect.start} />,
    },
    {
      id: "audit",
      label: "Deep audit",
      icon: ClipboardCheck,
      content: <AuditPanel account={selected} activeLocation={activeLocation} onReconnect={connect.start} />,
    },
    {
      id: "actions",
      label: "Action Center",
      icon: ListChecks,
      content: <ActionCenterPanel account={selected} activeLocation={activeLocation} onReconnect={connect.start} />,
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
      pills={
        activeLocation.staleLink && ready ? (
          <div
            role="status"
            className="flex w-full items-start justify-between gap-3 rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm"
          >
            <span>
              That link pointed to a location that isn&apos;t on this Google account, so{" "}
              <span className="font-medium">{locationTitle(ready.active)}</span> was opened instead.
            </span>
            <Button variant="ghost" size="xs" onClick={activeLocation.dismissStaleLink}>
              Dismiss
            </Button>
          </div>
        ) : undefined
      }
      sections={sections}
      navStyle="tabs"
      navLabel="Google Business sections"
      defaultSectionId={section}
      onSectionChange={(id) => go({ section: id as GmbSection })}
    />
  );
}
