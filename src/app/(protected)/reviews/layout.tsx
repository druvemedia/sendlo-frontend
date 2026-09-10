"use client";

import { Suspense } from "react";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { ErrorBanner } from "@/components/shared/error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * `/reviews` workspace shell (PLAN §6.2). Every review route renders inside the
 * console's existing `ChannelWorkspaceLayout` (the app sidebar already collapses
 * to a rail on `/reviews` via `WORKSPACE_ROUTE_PREFIXES`). This layout only adds
 * the workspace-scoped error boundary + a Suspense skeleton so a failure in one
 * review panel never takes down the app shell. Auth is inherited from the
 * parent `(protected)/layout.tsx` redirect — no per-route role check (the
 * backend enforces per-business ownership).
 */
function ReviewsSkeleton() {
  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-16 pt-5 sm:px-7" aria-hidden>
      <Skeleton className="h-3 w-32" />
      <Skeleton className="mt-4 h-28 w-full rounded-2xl" />
      <div className="mt-4 grid gap-5 lg:grid-cols-[172px_1fr]">
        <div className="hidden flex-col gap-2 lg:flex">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export default function ReviewsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ErrorBoundary
      fallback={(error, reset) => (
        <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
          <ErrorBanner
            message={`Something went wrong in Reviews. ${error.message}`.trim()}
          />
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={reset}
          >
            Try again
          </Button>
        </div>
      )}
    >
      <Suspense fallback={<ReviewsSkeleton />}>{children}</Suspense>
    </ErrorBoundary>
  );
}
