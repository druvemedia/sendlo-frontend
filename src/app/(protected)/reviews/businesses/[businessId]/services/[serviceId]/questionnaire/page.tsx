import { redirect } from "next/navigation";

/** O-07 deep link (PLAN §6.2) → the workspace Questionnaires section, service selected. */
export default async function QuestionnaireDeepLink({
  params,
}: {
  params: Promise<{ businessId: string; serviceId: string }>;
}) {
  const { businessId, serviceId } = await params;
  redirect(`/reviews?business=${businessId}&section=questionnaires&service=${serviceId}`);
}
