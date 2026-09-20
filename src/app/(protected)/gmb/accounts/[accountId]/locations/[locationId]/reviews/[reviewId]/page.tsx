import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace with this review open. A review that has since expired simply resolves to
 * "This review is no longer available." — the id is never stored anywhere. */
export default async function GmbReviewDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string; reviewId: string }>;
}) {
  const { accountId, locationId, reviewId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "reviews", location: locationId, review: reviewId }));
}
