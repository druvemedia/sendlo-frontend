import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace with this recurring series open. A series that no longer exists resolves to
 * "This recurring series is no longer available." — the id is never stored anywhere. */
export default async function GmbPostSeriesDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string; seriesId: string }>;
}) {
  const { accountId, locationId, seriesId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "post-series", location: locationId, series: seriesId }));
}
