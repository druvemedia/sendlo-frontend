"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Plus, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActiveLocationGate } from "@/components/gmb/active-location-gate";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { Pagination } from "@/components/gmb/pagination";
import { PostDetail, POST_UNAVAILABLE_MESSAGE } from "@/components/gmb/post-detail";
import { PostGenerateForm } from "@/components/gmb/post-generate-form";
import { ScheduleStatusBadge } from "@/components/gmb/post-schedule-status-badge";
import { PostThumbnail } from "@/components/gmb/post-thumbnail";
import { AutoApprovedBadge, WorkflowStatusBadge } from "@/components/gmb/workflow-status-badge";
import { formatDateTime } from "@/components/gmb/format";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { GMB_POSTS_PAGE_SIZE, useGmbPosts } from "@/hooks/gmb/useGmbPosts";
import { ctaLabel, effectiveBody, effectiveTitle, googlePostLine, isPublishSupported, postTypeLabel } from "@/lib/gmbPost";
import { locationTitle } from "@/lib/gmbLocation";
import { qk } from "@/lib/queryKeys";
import { GMB_POST_LIST_VIEWS, type GmbAccount, type GmbLocation, type GmbPost, type GmbPostListView } from "@/types/gmb";

/** POST-MGMT-1: the list views. Which posts each holds is decided by the backend (`?status=`), never here. */
const VIEW_LABEL: Record<GmbPostListView, string> = {
  all: "All",
  drafts: "Drafts",
  pending: "Pending",
  published: "Published",
  attention: "Needs attention",
  removed: "Removed from Google",
  discarded: "Discarded",
};

const VIEW_EMPTY: Record<GmbPostListView, { title: string; message: string }> = {
  all: { title: "No posts yet", message: "Generate a post to get an AI draft you can edit, approve and publish." },
  drafts: { title: "No drafts", message: "Posts waiting for your review or approval appear here." },
  pending: { title: "Nothing pending", message: "Approved posts waiting to be published, or scheduled, appear here." },
  published: { title: "No published posts yet", message: "Posts Sendlo has published to Google appear here, newest first — including ones you've since edited." },
  attention: { title: "Nothing needs attention", message: "Posts whose publication failed or couldn't be confirmed appear here." },
  removed: { title: "Nothing removed", message: "Published posts you removed from Google appear here." },
  discarded: { title: "Nothing discarded", message: "Posts you discard are kept here. Restore one to review it again." },
};

/**
 * The Posts section: the ACTIVE location's Local Posts → generate / open one → edit, approve, publish.
 * Which location that is comes from the workspace (`useActiveGmbLocation`, switched from the header) —
 * there is no picker here. State lives in the URL (`?location=&post=&page=&postView=`); nothing about a post
 * is stored in the browser. POST-MGMT-1: the list is filtered server-side by view, and failed (text-less)
 * generation attempts never appear in it.
 */
export function PostsPanel({
  account,
  activeLocation,
  onReconnect,
}: {
  account: GmbAccount;
  activeLocation: ActiveGmbLocationState;
  onReconnect: () => void;
}) {
  if (!account.connected) {
    return (
      <GmbEmptyState
        icon={Unplug}
        title="This Google account is disconnected"
        message="Reconnect it to create and publish posts."
        action={
          <Button size="sm" onClick={onReconnect}>
            Reconnect Google account
          </Button>
        }
      />
    );
  }

  return (
    <ActiveLocationGate
      state={activeLocation}
      empty={
        <GmbEmptyState
          icon={FileText}
          title="No locations yet"
          message="Discover and enable a location first — its posts will appear here."
        />
      }
    >
      {/* Keyed by location id: a switch remounts everything below, so a half-written post or an open
          Generate form for one location can never be submitted against the next. */}
      {(location) => <LocationPosts key={location.id} location={location} />}
    </ActiveLocationGate>
  );
}

function LocationPosts({ location }: { location: GmbLocation }) {
  const qc = useQueryClient();
  const { post: postId, page, postView, buildHref, go } = useGmbParams();
  // The list page isn't needed while a single post is open.
  const query = useGmbPosts(location.id, page, GMB_POSTS_PAGE_SIZE, { enabled: !postId, view: postView });
  const [generating, setGenerating] = useState(false);
  const [unavailableId, setUnavailableId] = useState<string | null>(null);

  // Opening any post dismisses a previous "no longer available" notice.
  useEffect(() => {
    if (postId) setUnavailableId(null);
  }, [postId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h2 className="break-words text-[15px] font-semibold tracking-tight">{locationTitle(location)}</h2>
          <LocationBadges location={location} />
        </div>
        {!postId && !generating && (
          <Button size="sm" onClick={() => setGenerating(true)}>
            <Plus className="size-3.5" aria-hidden="true" /> Generate post
          </Button>
        )}
      </div>

      {postId ? (
        <PostDetail
          key={postId}
          postId={postId}
          locationId={location.id}
          backHref={buildHref({ post: null })}
          onUnavailable={() => {
            setUnavailableId(postId);
            // The list may still show the missing post — re-read it (an unrated GET).
            void qc.invalidateQueries({ queryKey: qk.gmbPostsAll(location.id) });
            go({ post: null });
          }}
        />
      ) : (
        <>
          {generating && (
            <PostGenerateForm
              locationId={location.id}
              onCancel={() => setGenerating(false)}
              onGenerated={(post) => {
                setGenerating(false);
                go({ post: post.id });
              }}
            />
          )}

          {unavailableId && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm">
              <span>{POST_UNAVAILABLE_MESSAGE}</span>
              <Button variant="ghost" size="xs" onClick={() => setUnavailableId(null)}>
                Dismiss
              </Button>
            </div>
          )}

          <Tabs value={postView} onValueChange={(v) => go({ postView: v as GmbPostListView })}>
            <TabsList aria-label="Filter posts" className="flex-wrap">
              {GMB_POST_LIST_VIEWS.map((v) => (
                <TabsTrigger key={v} value={v}>
                  {VIEW_LABEL[v]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {query.isPending && <GmbLoading rows={3} label="Loading posts" />}
          {query.isError && <GmbErrorState error={query.error} onRetry={() => query.refetch()} />}

          {query.data && query.data.items.length === 0 && !query.isError &&
            (page > 1 ? (
              <GmbEmptyState
                icon={FileText}
                title="No posts on this page"
                message="There's nothing on this page any more."
                action={
                  <Link href={buildHref({ page: 1 })} className="text-sm underline">
                    Back to the first page
                  </Link>
                }
              />
            ) : (
              <GmbEmptyState icon={FileText} title={VIEW_EMPTY[postView].title} message={VIEW_EMPTY[postView].message} />
            ))}

          {query.data && query.data.items.length > 0 && (
            <>
              <PostRows posts={query.data.items} hrefForPost={(id) => buildHref({ post: id })} />
              <Pagination
                label="Posts pagination"
                noun="post"
                page={query.data.meta.page}
                pageSize={query.data.meta.page_size || GMB_POSTS_PAGE_SIZE}
                total={query.data.meta.total}
                hrefForPage={(p) => buildHref({ page: p })}
                fetching={query.isFetching}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

/**
 * One row per post, built entirely from the list response — each row already carries its workflow state,
 * so there is never a per-row detail request. Sendlo's workflow state and what's known about the post on
 * Google are shown as two separate things.
 */
function PostRows({ posts, hrefForPost }: { posts: GmbPost[]; hrefForPost: (id: string) => string }) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border">
      {posts.map((p) => {
        const created = formatDateTime(p.created_at);
        const published = p.published_at ? formatDateTime(p.published_at) : null;
        const google = googlePostLine(p);
        const button = ctaLabel(p.edited_cta_action_type);
        return (
          <li key={p.id}>
            <Link href={hrefForPost(p.id)} className="flex items-start gap-3 px-4 py-3 hover:bg-secondary/60">
              {p.image_status && <PostThumbnail post={p} size="row" className="mt-0.5" />}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">
                    {effectiveTitle(p) || effectiveBody(p).slice(0, 60) || `${postTypeLabel(p.post_type)} post`}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {postTypeLabel(p.post_type)}
                    </Badge>
                    <WorkflowStatusBadge status={p.workflow_status} />
                    <AutoApprovedBadge approvedBy={p.approved_by} />
                    {p.automation_hold_reason && (p.workflow_status === "GENERATED" || p.workflow_status === "EDITED") && (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Held for your review
                      </Badge>
                    )}
                    {p.schedule && <ScheduleStatusBadge status={p.schedule.status} />}
                  </span>
                </span>
                <span className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground">{effectiveBody(p) || "No text."}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  {published && <span>Published {published}</span>}
                  {created && <span>Created {created}</span>}
                  {button && <span>Button: {button}</span>}
                  {google && <span>On Google: {google}</span>}
                  {!isPublishSupported(p) && <span>Can&apos;t be published from Sendlo yet</span>}
                  {p.series && <span>From a recurring series</span>}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
