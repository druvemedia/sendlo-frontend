"use client";

import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Images, Loader2, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { MediaCard } from "@/features/instagram/components/media-card";
import { useMediaList, useSyncMedia } from "@/hooks/instagram/useMedia";
import { useMediaAutomationStatus } from "@/hooks/automation/useMediaAutomationStatus";

const LIMIT = 25;

// GET /accounts/{id}/media is the one real paginated (offset-based) list
// endpoint in the product — see INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §5.
export default function MediaLibraryPage({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = use(params);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError, error, refetch } = useMediaList(accountId, { limit: LIMIT, offset });
  const sync = useSyncMedia(accountId);

  const total = data?.total ?? 0;
  const items = data?.items ?? [];
  // One bulk call per page of results, not one per card — see
  // docs/WORKFLOW_ENGINE_INTEGRATION.md §3.
  const { data: automationStatus } = useMediaAutomationStatus(items.map((m) => m.platform_media_id));
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + LIMIT, total);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Media Library"
        description="Posts and reels synced from this Instagram account."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" render={<Link href="/dashboard/instagram-accounts" />}>
              <ArrowLeft className="size-3.5" />
              Back
            </Button>
            <Button onClick={() => sync.mutate()} disabled={sync.isPending}>
              {sync.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Sync latest posts
            </Button>
          </div>
        }
      />

      {isLoading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-lg" />
          ))}
        </div>
      )}

      {isError && <QueryErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && !isError && items.length === 0 && (
        <EmptyState
          icon={Images}
          title="No media synced yet"
          description="Sync this account to pull in its latest posts and reels."
          action={
            <Button onClick={() => sync.mutate()} disabled={sync.isPending}>
              {sync.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Sync latest posts
            </Button>
          }
        />
      )}

      {!isLoading && items.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((media) => (
              <MediaCard
                key={media.id}
                media={media}
                hasAutomation={!!automationStatus?.[media.platform_media_id]}
              />
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              {rangeStart}–{rangeEnd} of {total}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - LIMIT))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={offset + LIMIT >= total}
                onClick={() => setOffset((o) => o + LIMIT)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
