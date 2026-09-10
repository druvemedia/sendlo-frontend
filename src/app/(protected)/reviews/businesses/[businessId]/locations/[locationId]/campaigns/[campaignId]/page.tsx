import { redirect } from "next/navigation";

/** O-04/O-05 deep link (PLAN §6.2) → the workspace, this campaign selected. */
export default async function CampaignDeepLink({
  params,
}: {
  params: Promise<{ businessId: string; locationId: string; campaignId: string }>;
}) {
  const { businessId, locationId, campaignId } = await params;
  redirect(
    `/reviews?business=${businessId}&section=locations&location=${locationId}&campaign=${campaignId}`,
  );
}
