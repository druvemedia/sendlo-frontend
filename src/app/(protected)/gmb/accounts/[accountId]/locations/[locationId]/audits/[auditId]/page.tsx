import { redirect } from "next/navigation";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";

/** Deep link → the workspace's Deep audit section with this audit open. An audit that doesn't exist (or
 * belongs to someone else) resolves to "This audit isn't available." — the id is never stored anywhere. */
export default async function GmbAuditDeepLink({
  params,
}: {
  params: Promise<{ accountId: string; locationId: string; auditId: string }>;
}) {
  const { accountId, locationId, auditId } = await params;
  redirect(gmbDeepLinkHref({ account: accountId, section: "audit", location: locationId, audit: auditId }));
}
