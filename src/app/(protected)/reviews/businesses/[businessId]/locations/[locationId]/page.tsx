import { redirect } from "next/navigation";

/** O-03 deep link (PLAN §6.2) → the workspace Locations section, this location selected. */
export default async function LocationDeepLink({
  params,
}: {
  params: Promise<{ businessId: string; locationId: string }>;
}) {
  const { businessId, locationId } = await params;
  redirect(`/reviews?business=${businessId}&section=locations&location=${locationId}`);
}
