"use client";

import type { QuestionnaireDraftQuestion, QuestionnaireQuestionKind } from "@/types/review";

const KIND_LABEL: Record<QuestionnaireQuestionKind, string> = {
  SINGLE_SELECT: "Single choice",
  MULTI_SELECT: "Multiple choice",
  TEXT: "Free text",
};

/**
 * Read-only render of a draft's questions (O-07). The backend exposes NO
 * question/option edit endpoint — the owner reviews the AI output and then
 * publishes or discards. All strings are backend-authored and rendered as
 * text nodes (never `dangerouslySetInnerHTML`).
 */
export function QuestionnairePreview({
  questions,
  emptyLabel = "This draft has no questions.",
}: {
  questions: QuestionnaireDraftQuestion[];
  emptyLabel?: string;
}) {
  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  const ordered = [...questions].sort((a, b) => a.position - b.position);

  return (
    <ol className="space-y-3">
      {ordered.map((q, i) => (
        <li key={q.id} className="rounded-xl border border-border bg-card p-3.5">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
              {i + 1}.
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{q.prompt}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="rounded-full border border-border px-1.5 py-0.5">
                  {KIND_LABEL[q.kind] ?? q.kind}
                </span>
                <span className="rounded-full border border-border px-1.5 py-0.5">
                  {q.is_required ? "Required" : "Optional"}
                </span>
                {q.kind === "TEXT" && q.max_length != null && (
                  <span className="rounded-full border border-border px-1.5 py-0.5">
                    Max {q.max_length} characters
                  </span>
                )}
              </p>
              {q.options.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {[...q.options]
                    .sort((a, b) => a.position - b.position)
                    .map((o) => (
                      <li key={o.id} className="text-xs text-muted-foreground">
                        &bull; {o.label}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
