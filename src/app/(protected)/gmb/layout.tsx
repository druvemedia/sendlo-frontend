"use client";

import { Suspense } from "react";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { ErrorBanner } from "@/components/shared/error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * `/gmb` workspace shell: a workspace-scoped error boundary + Suspense skeleton so a failure in one
 * GMB panel never takes down the app shell. Auth is inherited from the parent `(protected)/layout.tsx`
 * redirect. The boundary shows fixed copy only — never the thrown error's message or stack.
 */
function GmbSkeleton() {
  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-16 pt-5 sm:px-7" aria-hidden>
      <Skeleton className="h-3 w-32" />
      <Skeleton className="mt-4 h-28 w-full rounded-2xl" />
      <Skeleton className="mt-4 h-9 w-56 rounded-xl" />
      <Skeleton className="mt-5 h-64 w-full rounded-2xl" />
    </div>
  );
}

export default function GmbLayout({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary
      fallback={(_error, reset) => (
        <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
          <ErrorBanner message="Something went wrong in Google Business. Please try again." />
          <Button variant="outline" size="sm" className="mt-3" onClick={reset}>
            Try again
          </Button>
        </div>
      )}
    >
      <Suspense fallback={<GmbSkeleton />}>{children}</Suspense>
    </ErrorBoundary>
  );
}
