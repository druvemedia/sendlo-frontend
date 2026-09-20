import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace's Locations section with this location open. */
export default async function GmbLocationDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string }>;
}) {
  const { accountId, locationId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "locations", location: locationId }));
}
