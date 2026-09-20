import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace with this post open. A post that no longer exists resolves to "This post is
 * no longer available." — the id is never stored anywhere. */
export default async function GmbPostDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string; postId: string }>;
}) {
  const { accountId, locationId, postId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "posts", location: locationId, post: postId }));
}
