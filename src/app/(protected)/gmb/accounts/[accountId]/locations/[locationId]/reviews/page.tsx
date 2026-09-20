import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace's Reviews section for this location. */
export default async function GmbLocationReviewsDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string }>;
}) {
  const { accountId, locationId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "reviews", location: locationId }));
}
