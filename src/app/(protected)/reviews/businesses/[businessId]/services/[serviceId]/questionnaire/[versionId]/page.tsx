import { redirect } from "next/navigation";

/** O-07 deep link to a specific draft version → workspace Questionnaires section. */
export default async function QuestionnaireVersionDeepLink({
  params,
}: {
  params: Promise<{ businessId: string; serviceId: string; versionId: string }>;
}) {
  const { businessId, serviceId, versionId } = await params;
  redirect(
    `/reviews?business=${businessId}&section=questionnaires&service=${serviceId}&version=${versionId}`,
  );
}
