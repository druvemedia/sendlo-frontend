import { Suspense } from "react";
import { BusinessDashboard } from "@/components/analytics/business/dashboard";
import { SectionSkeleton } from "@/components/analytics/business/parts";

export default function AnalyticsPage() {
  return (
    // `useSearchParams` needs a boundary for the static shell.
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1180px] px-5 pt-24 sm:px-7">
          <SectionSkeleton />
        </div>
      }
    >
      <BusinessDashboard />
    </Suspense>
  );
}
