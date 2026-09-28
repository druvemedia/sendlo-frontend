import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace's Post series section for this location. */
export default async function GmbLocationPostSeriesDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string }>;
}) {
  const { accountId, locationId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "post-series", location: locationId }));
}
