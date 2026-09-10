import { redirect } from "next/navigation";

/** O-06 deep link (PLAN §6.2) → the workspace Services section. */
export default async function ServicesDeepLink({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  redirect(`/reviews?business=${businessId}&section=services`);
}
