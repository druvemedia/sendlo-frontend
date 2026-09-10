import { Suspense } from "react";
import { ReviewsWorkspace } from "@/components/reviews/reviews-workspace";

/**
 * O-01 lands here in FRONTEND-3. For FRONTEND-1 Scope B this renders only the
 * workspace foundation placeholder — no business/campaign data is fetched.
 */
export default function ReviewsPage() {
  return (
    <Suspense fallback={null}>
      <ReviewsWorkspace />
    </Suspense>
  );
}
