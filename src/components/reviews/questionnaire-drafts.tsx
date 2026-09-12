"use client";

import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { PublishedQuestionnairePanel } from "@/components/reviews/published-questionnaire-panel";
import { QuestionnairePreview } from "@/components/reviews/questionnaire-preview";
import { QuestionnaireGenerateForm } from "@/components/reviews/questionnaire-generate-form";
import { ReviewEmptyState, ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { cn } from "@/lib/utils";
import { useReviewParams } from "@/components/reviews/use-review-params";
import {
  useDiscardDraft,
  usePublishDraft,
  useQuestionnaireDraft,
  useQuestionnaireDrafts,
} from "@/hooks/review/useReviewQuestionnaire";
import type { PublishQuestionnaireDraftResponse, QuestionnaireDraftStatus } from "@/types/review";

function StatusBadge({ status }: { status: QuestionnaireDraftStatus }) {
  if (status === "PUBLISHED") {
    return (
      <Badge variant="secondary" className="bg-success/15 text-[10px] text-success">
        Published
      </Badge>
    );
  }
  if (status === "ARCHIVED") {
    return (
      <Badge variant="outline" className="text-[10px] text-muted-foreground">
        Archived
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] text-foreground">
      Draft
    </Badge>
  );
}

/** O-07 / O-08 — draft list + read-only preview + generate / publish / discard. */
export function QuestionnaireDrafts({
  businessId,
  serviceId,
  serviceName,
}: {
  businessId: string;
  serviceId: string;
  serviceName: string;
}) {
  const { version: selectedFromUrl, go } = useReviewParams();
  const list = useQuestionnaireDrafts(businessId, serviceId);
  const publish = usePublishDraft(businessId, serviceId);
  const discard = useDiscardDraft(businessId, serviceId);

  const [generating, setGenerating] = useState(false);
  const [confirm, setConfirm] = useState<"publish" | "discard" | null>(null);
  const [published, setPublished] = useState<PublishQuestionnaireDraftResponse | null>(null);

  const drafts = useMemo(
    () => [...(list.data?.drafts ?? [])].sort((a, b) => b.version - a.version),
    [list.data],
  );
  const selectedId =
    (selectedFromUrl && drafts.some((d) => d.id === selectedFromUrl) && selectedFromUrl) ||
    drafts[0]?.id;
  const detail = useQuestionnaireDraft(businessId, serviceId, selectedId);

  if (list.isPending) return <ReviewLoading rows={3} label="Loading questionnaire drafts" />;
  if (list.isError) return <ReviewErrorState error={list.error} onRetry={() => list.refetch()} />;

  const busy = publish.isPending || discard.isPending;

  function onGenerated(draftId: string) {
    setGenerating(false);
    setPublished(null);
    go({ version: draftId });
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold">AI questionnaire — {serviceName}</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Generate a questionnaire with AI, review it, then publish it. Publishing replaces the
          live questionnaire for new customer sessions; anyone mid-review keeps the version they
          started with. There is no manual question editor — re-generate to change the questions.
        </p>
      </div>

      {published && (
        <p
          role="status"
          className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-xs text-success"
        >
          Published v{published.version}. New customer sessions now use this questionnaire
          {published.previous_version_id ? "; the previous version was archived" : ""}.
        </p>
      )}

      <PublishedQuestionnairePanel businessId={businessId} serviceId={serviceId} />

      <div className="flex items-center gap-2 pt-1">
        <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
        <h4 className="text-sm font-semibold text-foreground">Drafts</h4>
      </div>
      <p className="-mt-3 text-[11px] text-muted-foreground">
        A draft preview shows what publishing WOULD change — it is never itself live until you
        publish it.
      </p>

      {generating ? (
        <div className="rounded-2xl border border-border bg-card p-4">
          <h4 className="mb-3 text-sm font-semibold">Generate a new draft</h4>
          <QuestionnaireGenerateForm
            businessId={businessId}
            serviceId={serviceId}
            onGenerated={(d) => onGenerated(d.id)}
            onCancel={() => setGenerating(false)}
          />
        </div>
      ) : (
        <Button size="sm" onClick={() => setGenerating(true)}>
          <Sparkles className="size-3.5" aria-hidden="true" /> Generate draft
        </Button>
      )}

      {drafts.length === 0 && !generating ? (
        <ReviewEmptyState
          icon={FileText}
          title="No drafts yet"
          message="Generate your first AI questionnaire draft for this service, then publish it when it looks right."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,240px)_1fr]">
          <nav aria-label="Questionnaire drafts" className="space-y-1.5">
            {drafts.map((d) => {
              const active = d.id === selectedId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => go({ version: d.id })}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left text-sm transition-colors",
                    active ? "border-primary bg-accent" : "border-border bg-card hover:bg-secondary/60",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="font-medium">v{d.version}</span>
                    <StatusBadge status={d.status} />
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      {d.generated_by}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    {d.generation_model ? `${d.generation_model} · ` : ""}
                    {d.generated_at
                      ? formatDistanceToNow(new Date(d.generated_at), { addSuffix: true })
                      : formatDistanceToNow(new Date(d.created_at), { addSuffix: true })}
                  </span>
                </button>
              );
            })}
          </nav>

          <section aria-label="Draft preview" className="min-w-0 space-y-3">
            {detail.isPending ? (
              <ReviewLoading rows={3} label="Loading draft" />
            ) : detail.isError ? (
              <ReviewErrorState error={detail.error} onRetry={() => detail.refetch()} />
            ) : detail.data ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {detail.data.question_count} question
                    {detail.data.question_count === 1 ? "" : "s"}
                    {detail.data.generation_provider ? ` · ${detail.data.generation_provider}` : ""}
                  </p>
                  {detail.data.status === "DRAFT" && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setPublished(null);
                          setConfirm("publish");
                        }}
                      >
                        Publish
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setConfirm("discard")}
                      >
                        Discard
                      </Button>
                    </div>
                  )}
                </div>

                {(publish.isError || discard.isError) && (
                  <p role="alert" className="text-xs text-destructive">
                    {reviewErrorMessage(publish.error ?? discard.error)}
                  </p>
                )}

                <QuestionnairePreview questions={detail.data.questions} />
              </>
            ) : null}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={confirm === "publish"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Publish v${detail.data?.version ?? ""}?`}
        description={
          <>
            This becomes the live questionnaire for <strong>{serviceName}</strong>. Customers who
            start a review after publishing get these questions; anyone already mid-review keeps
            the version they started with. The current published version is archived.
          </>
        }
        confirmLabel="Publish"
        loading={publish.isPending}
        onConfirm={() => {
          if (!selectedId) return;
          publish
            .mutateAsync(selectedId)
            .then((res) => {
              setPublished(res);
              setConfirm(null);
              go({ version: null });
            })
            .catch(() => setConfirm(null));
        }}
      />

      <ConfirmDialog
        open={confirm === "discard"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Discard v${detail.data?.version ?? ""}?`}
        description="This draft is archived and removed from the list. Published questionnaires are not affected."
        confirmLabel="Discard draft"
        destructive
        loading={discard.isPending}
        onConfirm={() => {
          if (!selectedId) return;
          discard
            .mutateAsync(selectedId)
            .then(() => {
              setConfirm(null);
              go({ version: null });
            })
            .catch(() => setConfirm(null));
        }}
      />
    </div>
  );
}
