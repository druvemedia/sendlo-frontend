"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { GmbActionBlockedError } from "@/lib/gmbReply";
import { liveGoogleGuards, postBlockedError, postGuards, type PostGuards } from "@/lib/gmbPost";
import { photoPublishRisk } from "@/lib/gmbPostMedia";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { GmbPagedResult, GmbPost, GmbPostGenerateInput, GmbPostListView, GmbPostUpdateInput } from "@/types/gmb";

export const GMB_POSTS_PAGE_SIZE = 20;

/**
 * GMB-12C: with remote image generation the thumbnail is produced AFTER `generate` returns — the post comes
 * back with `image_status: "PENDING"`. A cached post/page holding a PENDING image is therefore re-read on this
 * interval until it settles (SUCCEEDED / FAILED / SKIPPED); polling stops by itself once nothing is PENDING,
 * and never runs for a hidden tab (TanStack's default).
 */
export const GMB_POST_IMAGE_POLL_MS = 5_000;

export function postImagePollInterval(post: Pick<GmbPost, "image_status"> | undefined): number | false {
  return post?.image_status === "PENDING" ? GMB_POST_IMAGE_POLL_MS : false;
}

export function pageImagePollInterval(page: GmbPagedResult<GmbPost> | undefined): number | false {
  return page?.items.some((p) => p.image_status === "PENDING") ? GMB_POST_IMAGE_POLL_MS : false;
}

/**
 * One page of a location's posts. Every row already carries its full workflow state, so nothing here (or
 * in the UI) ever fetches a post per row. No automatic retry; the previous page stays visible while the
 * next one loads.
 */
export function useGmbPosts(
  locationId: string | undefined,
  page: number,
  pageSize = GMB_POSTS_PAGE_SIZE,
  options: { enabled?: boolean; view?: GmbPostListView } = {},
) {
  const status = useAuthStore((s) => s.status);
  const view = options.view ?? "all";
  return useQuery({
    queryKey: qk.gmbPosts(locationId ?? "", page, pageSize, view),
    queryFn: () => gmb.listPosts(locationId as string, page, pageSize, view),
    enabled: status === "authenticated" && !!locationId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
    // Keep the previous PAGE visible while the next loads — but only within the same location. Another
    // location's rows must never stand in for this one's while it loads.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === locationId ? previous : undefined),
    refetchInterval: (query) => pageImagePollInterval(query.state.data),
  });
}

/** A separate cache from the list. A 404 means the post is gone / not the owner's — shown as "no longer
 * available", never as a retryable error. No focus refetch: an open editor holds unsaved edits. */
export function useGmbPost(postId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbPost(postId ?? ""),
    queryFn: () => gmb.getPost(postId as string),
    enabled: status === "authenticated" && !!postId,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
    // An open editor is safe: it copies the post into its form once (`defaultValues`), so a re-read while
    // the image settles never touches unsaved edits.
    refetchInterval: (query) => postImagePollInterval(query.state.data),
  });
}

/** Writes the server's post into its own cache entry AND into the matching row of every cached list page
 * of that location — list rows carry live workflow state, so a stale row would be a visible bug. No list
 * GET is made. */
export function patchPost(qc: QueryClient, post: GmbPost) {
  qc.setQueryData(qk.gmbPost(post.id), post);
  let movedView = false;
  let changesAll = false;
  qc.setQueriesData<GmbPagedResult<GmbPost>>({ queryKey: qk.gmbPostsAll(post.gmb_location_id) }, (page) => {
    if (!page) return page;
    const previous = page.items.find((p) => p.id === post.id && p.workflow_status !== post.workflow_status);
    if (previous) {
      movedView = true;
      // POST-MGMT-2: "all" excludes DISCARDED, so discard/restore change which posts belong in it.
      if (previous.workflow_status === "DISCARDED" || post.workflow_status === "DISCARDED") changesAll = true;
    }
    return { ...page, items: page.items.map((p) => (p.id === post.id ? post : p)) };
  });
  // POST-MGMT-1: a workflow change can move the post to another filtered view (e.g. Drafts -> Pending), so
  // the filtered lists of this location are re-read; the unfiltered "all" view keeps the in-place patch —
  // except when the post moves into or out of DISCARDED, which "all" excludes: then "all" is re-read too.
  if (movedView) {
    void qc.invalidateQueries({
      queryKey: qk.gmbPostsAll(post.gmb_location_id),
      predicate: (q) => q.queryKey.length > 6 && (changesAll || q.queryKey[6] !== "all"),
    });
  }
}

/** After a failure that reached the server the state may have changed (PUBLISH_FAILED / PUBLISH_UNKNOWN,
 * or our cache was stale): read the post once and write it everywhere, rather than assuming the
 * pre-request state. One request, never repeated. */
async function resyncPost(qc: QueryClient, postId: string) {
  try {
    // `retry: false` is explicit: `fetchQuery` only defaults it to false when the client's own default
    // is undefined, and the app default (`retry: 1`) would otherwise issue a second GET.
    const fresh = await qc.fetchQuery({
      queryKey: qk.gmbPost(postId),
      queryFn: () => gmb.getPost(postId),
      staleTime: 0,
      retry: false,
    });
    patchPost(qc, fresh);
  } catch {
    /* the original error is what the user sees; a failed re-read changes nothing */
  }
}

function cachedPost(qc: QueryClient, postId: string): GmbPost | null {
  return qc.getQueryData<GmbPost>(qk.gmbPost(postId)) ?? null;
}

/** Re-checks the state machine against the cache at call time (the UI hides controls, but a handler must
 * not rely on that). An unknown state blocks the action. */
function assertAllowed(
  qc: QueryClient,
  postId: string,
  allowed: (g: PostGuards) => boolean,
  kind: "edit" | "approve" | "publish" | "discard" | "restore",
) {
  const post = cachedPost(qc, postId);
  if (!post) throw postBlockedError(kind);
  if (!allowed(postGuards(post))) {
    throw postBlockedError(kind === "publish" && post.post_type !== "UPDATE" ? "publishUnsupported" : kind);
  }
}

export function useGenerateGmbPost(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbPostGenerateInput) => gmb.generatePost(locationId, input),
    retry: false,
    onSuccess: (post) => {
      qc.setQueryData(qk.gmbPost(post.id), post);
      // A new row and a new total: the one case where the list itself has to be read again.
      void qc.invalidateQueries({ queryKey: qk.gmbPostsAll(locationId) });
    },
  });
}

/** Full replacement: the input type is the complete payload, never `Partial<>`. */
export function useUpdateGmbPost(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GmbPostUpdateInput) => {
      assertAllowed(qc, postId, (g) => g.canEdit, "edit");
      return gmb.updatePost(postId, input);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409 && !(error instanceof GmbActionBlockedError)) {
        await resyncPost(qc, postId);
      }
    },
  });
}

export function useApproveGmbPost(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      assertAllowed(qc, postId, (g) => g.canApprove, "approve");
      return gmb.approvePost(postId);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409 && !(error instanceof GmbActionBlockedError)) {
        await resyncPost(qc, postId);
      }
    },
  });
}

/**
 * Takes no variables: there is nothing to pass but the post it was created for. A failure PERSISTS a new
 * state (PUBLISH_FAILED, or PUBLISH_UNKNOWN) before the HTTP error is raised, so after any failure that
 * reached the server the post is re-read once. A 429 changes nothing server-side, so it triggers no
 * re-read. Never retried automatically — least of all from PUBLISH_UNKNOWN, which the backend blocks.
 */
export function usePublishGmbPost(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    /** Fix B: `withoutPhoto` is the owner's explicit choice to publish while the photo is not ready (or its
     * state is unknown). Without it, a cached post whose photo is not ready is refused locally — no request. */
    mutationFn: async (options: { withoutPhoto?: boolean } | void) => {
      assertAllowed(qc, postId, (g) => g.canPublish, "publish");
      if (!(options && options.withoutPhoto) && photoPublishRisk(cachedPost(qc, postId)) !== null) {
        throw postBlockedError("publishPhotoPending");
      }
      return gmb.publishPost(postId);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof GmbActionBlockedError) return;
      if (error instanceof ApiError && error.status === 429) return;
      await resyncPost(qc, postId);
    },
  });
}

/**
 * GMB-12H-1: "Update on Google" — the complete new content, approved and applied IN PLACE to the live Google
 * post (never a new one). Allowed only while the cached post says `can_update_on_google`. A failure never
 * changes the post server-side, but the cache may have been stale (e.g. the link expired, or it was already
 * removed), so any failure that reached the server re-reads the post once — except a 429. Never retried.
 */
export function useUpdateGmbPostOnGoogle(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GmbPostUpdateInput) => {
      if (!liveGoogleGuards(cachedPost(qc, postId)).canUpdateOnGoogle) throw postBlockedError("googleUpdate");
      return gmb.updatePostOnGoogle(postId, input);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof GmbActionBlockedError) return;
      if (error instanceof ApiError && (error.status === 429 || error.status === 422)) return;
      await resyncPost(qc, postId);
    },
  });
}

/** GMB-12H-1: "Unpublish from Google". Takes no variables. Same re-read rule as above; never retried. */
export function useUnpublishGmbPostFromGoogle(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!liveGoogleGuards(cachedPost(qc, postId)).canUnpublishFromGoogle) throw postBlockedError("unpublish");
      return gmb.unpublishPostFromGoogle(postId);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof GmbActionBlockedError) return;
      if (error instanceof ApiError && error.status === 429) return;
      await resyncPost(qc, postId);
    },
  });
}

/**
 * POST-MGMT-2: Discard / Restore. Only the server's returned post is written to the caches; `patchPost`
 * re-reads the filtered list views because the workflow state changed. A 409 (the state moved under us, e.g.
 * a scheduled publish already started) re-reads the post. Never retried.
 */
export function useDiscardGmbPost(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      assertAllowed(qc, postId, (g) => g.canDiscard, "discard");
      return gmb.discardPost(postId);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409 && !(error instanceof GmbActionBlockedError)) {
        await resyncPost(qc, postId);
      }
    },
  });
}

export function useRestoreGmbPost(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      assertAllowed(qc, postId, (g) => g.canRestore, "restore");
      return gmb.restorePost(postId);
    },
    retry: false,
    onSuccess: (post) => patchPost(qc, post),
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409 && !(error instanceof GmbActionBlockedError)) {
        await resyncPost(qc, postId);
      }
    },
  });
}

/**
 * GMB-12I-1: "Check Google" for a PUBLISH_UNKNOWN post. Only the server's returned post is written to the
 * caches (never a client-assumed state), and the location's list pages are re-read. Never retried.
 */
export function useVerifyPostPublication(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.verifyPostPublication(postId),
    retry: false,
    onSuccess: (result) => {
      patchPost(qc, result.post);
      void qc.invalidateQueries({ queryKey: qk.gmbPostsAll(result.post.gmb_location_id) });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 429) return;
      await resyncPost(qc, postId);
    },
  });
}

/** GMB-12I-1: "Mark as not published" (explicit confirmation is in the request). Server state only. */
export function useMarkPostNotPublished(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.markPostNotPublished(postId),
    retry: false,
    onSuccess: (post) => {
      patchPost(qc, post);
      void qc.invalidateQueries({ queryKey: qk.gmbPostsAll(post.gmb_location_id) });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 429) return;
      await resyncPost(qc, postId);
    },
  });
}
