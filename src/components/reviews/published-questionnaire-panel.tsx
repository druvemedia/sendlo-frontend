"use client";

import { formatDistanceToNow } from "date-fns";
import { Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { QuestionnairePreview } from "@/components/reviews/questionnaire-preview";
import { ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { ApiError } from "@/services/error";
import { usePublishedQuestionnaire } from "@/hooks/review/useReviewQuestionnaire";

/**
 * GAP-4 — the LIVE/PUBLISHED questionnaire, i.e. exactly what a new collector
 * session gets right now for this service. Deliberately a separate, visually
 * distinct panel from the DRAFT preview below it (`QuestionnaireDrafts`) —
 * never rendered inside the same card, and never restyled to look like a
 * draft or vice versa, so an owner can't mistake one for the other.
 *
 * A 404 here is the checkpoint's documented "no published version yet"
 * outcome (§7 Case A) — a normal empty state, not an error banner. Any other
 * failure status IS a real error and gets the standard retryable state.
 */
export function PublishedQuestionnairePanel({
  businessId,
  serviceId,
}: {
  businessId: string;
  serviceId: string;
}) {
  const query = usePublishedQuestionnaire(businessId, serviceId);

  const notPublishedYet = query.isError && query.error instanceof ApiError && query.error.status === 404;

  return (
    <section
      aria-labelledby="live-questionnaire-heading"
      className="rounded-2xl border border-success/30 bg-success/5 p-4"
    >
      <div className="flex items-center gap-2">
        <Radio className="size-4 text-success" aria-hidden="true" />
        <h4 id="live-questionnaire-heading" className="text-sm font-semibold text-foreground">
          Live questionnaire
        </h4>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        What customers answer right now, on a brand-new session.
      </p>

      <div className="mt-3">
        {query.isPending ? (
          <ReviewLoading rows={2} label="Loading live questionnaire" />
        ) : notPublishedYet ? (
          <p className="rounded-lg border border-dashed border-border bg-card px-3 py-2.5 text-xs text-muted-foreground">
            Nothing published yet. Publish a draft below to make it available to customers.
          </p>
        ) : query.isError ? (
          <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="bg-success/15 text-[10px] text-success">
                Live · v{query.data.version}
              </Badge>
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                {query.data.is_business_override ? "Business override" : "Niche default"}
              </Badge>
              <span className="text-[11px] text-muted-foreground">
                {query.data.question_count} question{query.data.question_count === 1 ? "" : "s"}
              </span>
              {query.data.published_at && (
                <span className="text-[11px] text-muted-foreground">
                  · published {formatDistanceToNow(new Date(query.data.published_at), { addSuffix: true })}
                </span>
              )}
            </div>
            <div className="mt-3">
              <QuestionnairePreview questions={query.data.questions} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
