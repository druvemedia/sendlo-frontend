import { redirect } from "next/navigation";

/** O-09 deep link (PLAN §6.2) → the workspace Context section. */
export default async function ContextDeepLink({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  redirect(`/reviews?business=${businessId}&section=context`);
}
