"use client";

import { useMemo } from "react";
import { ListChecks, MessageSquareText } from "lucide-react";
import { ButtonLink } from "@/components/reviews/button-link";
import { QuestionnaireDrafts } from "@/components/reviews/questionnaire-drafts";
import { ReviewEmptyState, ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { cn } from "@/lib/utils";
import { useReviewParams } from "@/components/reviews/use-review-params";
import { useServiceOfferings } from "@/hooks/review/useReviewServices";

/**
 * O-07 / O-08 host — the workspace "Questionnaires" section. Questionnaires are
 * per (business, service), so the owner first picks one of the business's
 * **enabled** services (O-06), then manages that service's AI drafts.
 */
export function QuestionnairePanel({ businessId }: { businessId: string }) {
  const query = useServiceOfferings(businessId);
  const { service: serviceFromUrl, go } = useReviewParams();

  const enabled = useMemo(
    () =>
      [...(query.data?.services ?? [])]
        .filter((s) => s.is_enabled)
        .sort((a, b) => a.position - b.position),
    [query.data],
  );

  if (query.isPending) return <ReviewLoading rows={3} label="Loading questionnaire setup" />;
  if (query.isError) return <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />;

  if (!query.data.niche_id) {
    return (
      <ReviewEmptyState
        icon={ListChecks}
        title="Set a niche first"
        message="Questionnaires are generated from the niche's catalog services. Pick a niche on the business, then turn services on."
        action={<ButtonLink href={`/reviews/businesses/${businessId}/edit`}>Edit business</ButtonLink>}
      />
    );
  }

  if (enabled.length === 0) {
    return (
      <ReviewEmptyState
        icon={MessageSquareText}
        title="Turn on a service first"
        message="A questionnaire belongs to a service. Enable at least one service for this business, then come back to generate its questionnaire."
        action={
          <ButtonLink href={`/reviews?business=${businessId}&section=services`}>
            Go to Services
          </ButtonLink>
        }
      />
    );
  }

  const selected = enabled.find((s) => s.id === serviceFromUrl) ?? enabled[0];

  return (
    <div className="space-y-4">
      <div className={cn("max-w-sm", enabled.length === 1 && "hidden")}>
        <label htmlFor="rq-service" className="block text-xs font-medium text-muted-foreground">
          Service
        </label>
        <select
          id="rq-service"
          value={selected.id}
          onChange={(e) => go({ service: e.target.value, version: null })}
          className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          {enabled.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <QuestionnaireDrafts
        key={selected.id}
        businessId={businessId}
        serviceId={selected.id}
        serviceName={selected.name}
      />
    </div>
  );
}
