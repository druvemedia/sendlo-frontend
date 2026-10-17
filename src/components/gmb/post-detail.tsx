"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CalendarClock, Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { GoogleMediaStatusBadge, ImageStatusBadge } from "@/components/gmb/post-media-status-badge";
import { PostEditor } from "@/components/gmb/post-editor";
import { PostSchedule } from "@/components/gmb/post-schedule";
import { PostThumbnail } from "@/components/gmb/post-thumbnail";
import { PostWorkflowActions } from "@/components/gmb/post-workflow-actions";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { AutoApprovedBadge, WorkflowStatusBadge } from "@/components/gmb/workflow-status-badge";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbPost, useVerifyPostPublication } from "@/hooks/gmb/useGmbPosts";
import { PostPublicationCheck, PUBLICATION_CHECK_MESSAGES } from "@/components/gmb/post-publication-check";
import { isGmbNotFound } from "@/lib/gmbErrors";
import { holdReasonMessage } from "@/lib/gmbPostAutomation";
import {
  ctaLabel,
  effectiveBody,
  effectiveTitle,
  googlePostLine,
  isPublishSupported,
  postGuards,
  postTypeLabel,
} from "@/lib/gmbPost";
import type { GmbPost } from "@/types/gmb";

export const POST_UNAVAILABLE_MESSAGE = "This post is no longer available.";

const FROZEN_TITLES: Record<string, string | undefined> = {
  APPROVED: "Approved content (what will be published)",
  PUBLISHED: "Published content",
  PUBLISH_FAILED: "Approved content (publish failed)",
  PUBLISH_UNKNOWN: "Approved content (publish not confirmed)",
  UNPUBLISHED: "Last published content (removed from Google)",
};

const EDIT_RESETS_APPROVAL =
  "Saving an edit returns this post to “Edited” — you'll need to approve it again before it can be published.";
const EDIT_STARTS_NEW_VERSION =
  "Saving an edit starts a new version of this post. It doesn't change the post that's already on Google — publishing the new version later would create another post.";
// GMB-12H-1
export const PUBLISHED_EDIT_WARNING =
  "Editing this post in Sendlo does not change the post that's already on Google. Use “Update on Google” to change the live post.";
const GOOGLE_UPDATE_NOTICE =
  "Your changes will replace the text and button of the post that's live on Google now (the image stays the same). Saving approves this version.";

function Block({
  title,
  children,
  tone,
  role,
}: {
  title: string;
  children: React.ReactNode;
  tone?: "warning" | "destructive";
  role?: "alert";
}) {
  const border =
    tone === "warning" ? "border-warning/50 bg-warning/10" : tone === "destructive" ? "border-destructive/30 bg-destructive/5" : "border-border bg-card";
  return (
    <div role={role} className={`rounded-xl border p-3 ${border}`}>
      <p className="text-xs font-semibold">{title}</p>
      <div className="mt-1.5 text-sm">{children}</div>
    </div>
  );
}

/**
 * One opened post. A 404 (gone, or not the owner's) is shown as "no longer available" and reported via
 * `onUnavailable` so the parent can return to the list — never as a retryable server error. The post id is
 * only ever in the URL, never in browser storage.
 *
 * `locationId` is the location the workspace is working in. A post whose own `gmb_location_id` differs
 * (e.g. a hand-edited `?location=B&post=<A's post>`) is treated exactly like a missing one: never
 * rendered — and so never editable, approvable or publishable — under the wrong location. The backend
 * still decides access; this only keeps the screen consistent with the selected location.
 */
export function PostDetail({
  postId,
  locationId,
  backHref,
  onUnavailable,
}: {
  postId: string;
  locationId: string;
  backHref: string;
  onUnavailable: () => void;
}) {
  const query = useGmbPost(postId);
  const otherLocation = query.data !== undefined && query.data.gmb_location_id !== locationId;
  const unavailable = isGmbNotFound(query.error) || otherLocation;

  useEffect(() => {
    if (unavailable) onUnavailable();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unavailable]);

  const back = (
    <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-3.5" aria-hidden="true" /> All posts
    </Link>
  );

  if (query.isPending) return <GmbLoading rows={3} label="Loading post" />;

  if (unavailable) {
    return (
      <div className="space-y-3">
        {back}
        <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Inbox className="size-4.5" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold">{POST_UNAVAILABLE_MESSAGE}</p>
          <p className="max-w-xs text-xs text-muted-foreground">Go back to the list to see what&apos;s current.</p>
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-3">
        {back}
        <GmbErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {back}
      <PostView post={query.data} />
    </div>
  );
}

function PostView({ post }: { post: GmbPost }) {
  const [editing, setEditing] = useState<false | "edit" | "google-update">(false);
  const { buildHref } = useGmbParams();
  const status = post.workflow_status;
  const guards = postGuards(post);
  const supported = isPublishSupported(post);
  const googleLine = googlePostLine(post);
  const approvedAt = formatDateTime(post.approved_at);
  const publishedAt = formatDateTime(post.published_at);
  const holdMessage = holdReasonMessage(post.automation_hold_reason);
  const verifyPublication = useVerifyPostPublication(post.id);
  const googleUpdatedAt = formatDateTime(post.google_updated_at ?? null);
  const googleDeletedAt = formatDateTime(post.google_deleted_at ?? null);

  return (
    <section aria-labelledby={`gmb-post-${post.id}`} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`gmb-post-${post.id}`} className="text-[15px] font-semibold tracking-tight">
          {effectiveTitle(post) || `${postTypeLabel(post.post_type)} post`}
        </h2>
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{postTypeLabel(post.post_type)}</Badge>
          <WorkflowStatusBadge status={status} />
          <AutoApprovedBadge approvedBy={post.approved_by} />
        </span>
      </div>

      {/* GMB-10H-4: a lightweight association only — this post IS a normal generated post (see
          `post-schedule.tsx`'s own workflow, unchanged); nothing about approval/publish is duplicated
          here, just a link back to the series that produced it. */}
      {post.series && (
        <Link
          href={buildHref({ section: "post-series", location: post.gmb_location_id, series: post.series.series_id })}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <CalendarClock className="size-3.5" aria-hidden="true" />
          Part of a recurring series · {post.series.occurrence_date}
        </Link>
      )}

      {post.image_status && (
        <div className="flex flex-wrap items-start gap-3">
          <PostThumbnail post={post} size="detail" />
          <span className="flex flex-wrap items-center gap-1.5 pt-1">
            <ImageStatusBadge status={post.image_status} />
            <GoogleMediaStatusBadge status={post.google_media_status} />
          </span>
        </div>
      )}

      {!supported && (
        <p role="note" className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
          Sendlo can&apos;t publish {postTypeLabel(post.post_type)} posts to Google yet. You can draft, edit and approve
          them here.
        </p>
      )}

      {googleLine && <p className="text-xs text-muted-foreground">On Google: {googleLine}</p>}

      {holdMessage && (status === "GENERATED" || status === "EDITED") && (
        // GMB-12H-2: why the system did not approve (or withdrew) this series draft. Only while it is still
        // a draft — once the owner approves it, the reason no longer applies.
        <Block title="Held for your review">
          <p>{holdMessage}</p>
        </Block>
      )}

      {status === "GENERATED" && <p role="status" className="text-xs text-muted-foreground">AI draft — edit it if you like, then approve.</p>}
      {status === "EDITED" && <p role="status" className="text-xs text-muted-foreground">Edited by you — approve it to freeze this version.</p>}
      {status === "APPROVED" && (
        <p role="status" className="text-sm font-medium">
          {supported ? "Approved — Ready to publish" : "Approved"}
          {approvedAt ? <span className="font-normal text-muted-foreground"> · {approvedAt}</span> : null}
        </p>
      )}
      {status === "PUBLISHED" && (
        <p role="status" className="text-sm font-medium">
          Published to Google{publishedAt ? <span className="font-normal text-muted-foreground"> · {publishedAt}</span> : null}
          {googleUpdatedAt ? <span className="font-normal text-muted-foreground"> · last updated on Google {googleUpdatedAt}</span> : null}
        </p>
      )}
      {status === "PUBLISHED" && (
        <p className="rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
          {PUBLISHED_EDIT_WARNING}
        </p>
      )}
      {status === "UNPUBLISHED" && (
        <p role="status" className="text-sm font-medium">
          Removed from Google{googleDeletedAt ? <span className="font-normal text-muted-foreground"> · {googleDeletedAt}</span> : null}
          <span className="block text-xs font-normal text-muted-foreground">
            Editing creates a new version; publishing it creates a new Google post.
          </span>
        </p>
      )}

      {status === "PUBLISH_FAILED" && (
        <Block title="Publishing failed" tone="destructive">
          <p role="alert">{post.publish_error ?? "Google did not confirm the post as successfully published."}</p>
          {guards.canPublish && (
            <p className="mt-1 text-xs text-muted-foreground">You can retry publishing, or edit the post first.</p>
          )}
        </Block>
      )}

      {status === "PUBLISH_UNKNOWN" && (
        // The whole warning (headline + explanation) is one alert region so it is announced together.
        <Block title="We couldn't confirm whether this post was created on Google" tone="warning" role="alert">
          <div className="space-y-1.5">
            <p className="flex items-start gap-1.5 font-medium">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>Google may already have created this post.</span>
            </p>
            <p>
              Check Google Business Profile directly before editing and republishing. Editing creates a new attempt and
              does not fix or remove any post that may already exist.
            </p>
            <p className="text-xs text-foreground">
              Sendlo won&apos;t retry this automatically, and there is no retry button — publishing again could create
              a duplicate post.
            </p>
            {post.publish_error && <p className="text-xs text-foreground">{post.publish_error}</p>}
          </div>
          <PostPublicationCheck post={post} verify={verifyPublication} />
        </Block>
      )}
      {status === "PUBLISHED" && (verifyPublication.data?.outcome === "FOUND_LINKED" || verifyPublication.data?.outcome === "FOUND_EXPIRED") && (
        // GMB-12I-1: the check just resolved this post; the UNKNOWN block above is gone with it.
        <p role="status" className="text-xs">
          {PUBLICATION_CHECK_MESSAGES[verifyPublication.data.outcome]}
        </p>
      )}

      {editing === "google-update" ? (
        <PostEditor
          post={post}
          mode="google-update"
          notice={GOOGLE_UPDATE_NOTICE}
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      ) : editing ? (
        <PostEditor
          post={post}
          notice={status === "PUBLISHED" ? EDIT_STARTS_NEW_VERSION : status && status !== "GENERATED" && status !== "EDITED" ? EDIT_RESETS_APPROVAL : undefined}
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <PostContent post={post} />
      )}

      {post.workflow_status && !guards.canEdit && !guards.canRestore && (
        <p className="text-xs text-muted-foreground">No actions are available for this status.</p>
      )}

      <PostSchedule post={post} />

      <PostWorkflowActions
        post={post}
        editing={editing !== false}
        onEdit={() => setEditing("edit")}
        onUpdateOnGoogle={() => setEditing("google-update")}
      />
    </section>
  );
}

/** The content as it stands: the frozen approved snapshot once approved, otherwise the live draft. The
 * structured button is shown as its own labelled item, apart from the free-text CTA text. */
function PostContent({ post }: { post: GmbPost }) {
  const status = post.workflow_status;
  const frozen = status && Object.prototype.hasOwnProperty.call(FROZEN_TITLES, status) ? FROZEN_TITLES[status] : undefined;
  const title = frozen ? post.approved_title : effectiveTitle(post);
  const body = frozen ? (post.approved_body ?? effectiveBody(post)) : effectiveBody(post);
  const ctaText = frozen ? post.approved_cta_text : (post.edited_cta_text ?? post.cta_text);
  const ctaType = frozen ? post.approved_cta_action_type : post.edited_cta_action_type;
  const ctaUrl = frozen ? post.approved_cta_url : post.edited_cta_url;

  return (
    <Block title={frozen ?? "Draft"}>
      <dl className="space-y-2">
        <div>
          <dt className="text-[11px] font-medium text-muted-foreground">Title</dt>
          <dd>{title || <span className="text-muted-foreground">No title</span>}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-muted-foreground">Post text</dt>
          <dd className="whitespace-pre-wrap">{body || <span className="text-muted-foreground">No text</span>}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-muted-foreground">CTA text</dt>
          <dd>{ctaText || <span className="text-muted-foreground">None</span>}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-muted-foreground">Button</dt>
          <dd className="break-words">
            {ctaType ? (
              <>
                {ctaLabel(ctaType)}
                {ctaType === "CALL" ? <span className="text-muted-foreground"> · uses this location&apos;s phone number</span> : ctaUrl ? <span className="text-muted-foreground"> · {ctaUrl}</span> : null}
              </>
            ) : (
              <span className="text-muted-foreground">No button</span>
            )}
          </dd>
        </div>
      </dl>
    </Block>
  );
}
