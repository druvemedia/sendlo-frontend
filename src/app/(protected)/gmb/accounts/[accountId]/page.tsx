import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the GMB workspace, scoped to this Google account. */
export default async function GmbAccountDeepLink({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "locations" }));
}
