import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace's Posts section for this location. */
export default async function GmbLocationPostsDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string }>;
}) {
  const { accountId, locationId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "posts", location: locationId }));
}
