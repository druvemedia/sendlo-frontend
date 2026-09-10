import { redirect } from "next/navigation";

/** Deep link → the workspace, scoped to this business. */
export default async function BusinessDeepLink({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  redirect(`/reviews?business=${businessId}&section=overview`);
}
