"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileText, Plus, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { Pagination } from "@/components/gmb/pagination";
import { PostDetail, POST_UNAVAILABLE_MESSAGE } from "@/components/gmb/post-detail";
import { PostGenerateForm } from "@/components/gmb/post-generate-form";
import { WorkflowStatusBadge } from "@/components/gmb/workflow-status-badge";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import { GMB_POSTS_PAGE_SIZE, useGmbPosts } from "@/hooks/gmb/useGmbPosts";
import { ctaLabel, effectiveBody, effectiveTitle, googlePostLine, isPublishSupported, postTypeLabel } from "@/lib/gmbPost";
import { locationTitle } from "@/lib/gmbLocation";
import { qk } from "@/lib/queryKeys";
import type { GmbAccount, GmbLocation, GmbPost } from "@/types/gmb";

/**
 * The Posts section: pick a location → its Local Posts → generate / open one → edit, approve, publish.
 * State lives in the URL (`?location=&post=&page=`); nothing about a post is stored in the browser.
 */
export function PostsPanel({ account, onReconnect }: { account: GmbAccount; onReconnect: () => void }) {
  const { location: locationId, buildHref } = useGmbParams();
  const locations = useGmbLocations(account.id, { enabled: account.connected });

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

  if (locations.isPending) return <GmbLoading rows={3} label="Loading locations" />;
  if (locations.isError && !locations.data) return <GmbErrorState error={locations.error} onRetry={() => locations.refetch()} />;

  const list = locations.data ?? [];

  if (!locationId) {
    if (list.length === 0) {
      return (
        <GmbEmptyState
          icon={FileText}
          title="No locations yet"
          message="Discover and enable a location first — its posts will appear here."
        />
      );
    }
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Posts</h2>
          <p className="text-xs text-muted-foreground">Choose a location to see and create its posts.</p>
        </div>
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {list.map((loc) => (
            <li key={loc.id}>
              <Link href={buildHref({ location: loc.id })} className="flex flex-col gap-1.5 px-4 py-3 hover:bg-secondary/60">
                <span className="truncate text-sm font-medium">{locationTitle(loc)}</span>
                <LocationBadges location={loc} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const selected = list.find((l) => l.id === locationId);
  if (!selected) {
    return (
      <div className="space-y-3">
        <Link href={buildHref({ location: null })} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> All locations
        </Link>
        <GmbEmptyState title="Location not found" message="This location isn't in your discovered list. It may have been removed, or the link is out of date." />
      </div>
    );
  }

  return <LocationPosts location={selected} />;
}

function LocationPosts({ location }: { location: GmbLocation }) {
  const qc = useQueryClient();
  const { post: postId, page, buildHref, go } = useGmbParams();
  // The list page isn't needed while a single post is open.
  const query = useGmbPosts(location.id, page, GMB_POSTS_PAGE_SIZE, { enabled: !postId });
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
          <Link href={buildHref({ location: null })} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> All locations
          </Link>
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
              <GmbEmptyState
                icon={FileText}
                title="No posts yet"
                message="Generate a post to get an AI draft you can edit, approve and publish."
              />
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
        const google = googlePostLine(p);
        const button = ctaLabel(p.edited_cta_action_type);
        return (
          <li key={p.id}>
            <Link href={hrefForPost(p.id)} className="block px-4 py-3 hover:bg-secondary/60">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-medium text-foreground">
                  {effectiveTitle(p) || effectiveBody(p).slice(0, 60) || `${postTypeLabel(p.post_type)} post`}
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="text-[10px]">
                    {postTypeLabel(p.post_type)}
                  </Badge>
                  <WorkflowStatusBadge status={p.workflow_status} />
                </span>
              </span>
              <span className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground">{effectiveBody(p) || "No text."}</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                {created && <span>Created {created}</span>}
                {button && <span>Button: {button}</span>}
                {google && <span>On Google: {google}</span>}
                {!isPublishSupported(p) && <span>Can&apos;t be published from Sendlo yet</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
