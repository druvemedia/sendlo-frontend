"use client";

import { Suspense } from "react";
import { AnalyticsView } from "@/components/reviews/analytics-view";

/**
 * O-10 — RC-6 owner analytics. Its own route (PLAN §6.2); reached from the
 * Reviews workspace with `?business=`. Inherits the reviews `layout.tsx`
 * ErrorBoundary; the local Suspense satisfies `useSearchParams`.
 */
export default function ReviewsAnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <AnalyticsView />
    </Suspense>
  );
}
