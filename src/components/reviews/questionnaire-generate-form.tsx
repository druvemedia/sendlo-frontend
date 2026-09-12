"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ApiError } from "@/services/error";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { useGenerateDraft } from "@/hooks/review/useReviewQuestionnaire";
import type { QuestionnaireDraftResponse } from "@/types/review";

const schema = z.object({
  objective: z
    .string()
    .trim()
    .max(2000, "Keep the objective under 2000 characters")
    .optional()
    .or(z.literal("")),
});
type Values = z.infer<typeof schema>;

/**
 * O-07 "Generate draft". The only authoring input the backend accepts is an
 * optional free-text `objective` prompt for the AI generator. The call runs the
 * model synchronously and can take up to ~a minute — the button stays disabled
 * and a `role="status"` line announces progress (no fake progress bar).
 */
export function QuestionnaireGenerateForm({
  businessId,
  serviceId,
  onGenerated,
  onCancel,
}: {
  businessId: string;
  serviceId: string;
  onGenerated: (draft: QuestionnaireDraftResponse) => void;
  onCancel?: () => void;
}) {
  const generate = useGenerateDraft(businessId, serviceId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { objective: "" },
  });

  const apiError = generate.error instanceof ApiError ? generate.error : null;

  function onSubmit(values: Values) {
    if (generate.isPending) return;
    generate
      .mutateAsync(values.objective?.trim() ? { objective: values.objective.trim() } : {})
      .then(onGenerated)
      .catch(() => {
        /* surfaced via `apiError` below */
      });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
      {apiError && <ErrorBanner message={reviewErrorMessage(apiError)} />}

      <FormField
        label="What should this questionnaire focus on?"
        htmlFor="rq-objective"
        error={errors.objective?.message}
        hint="Optional. A short brief for the AI, e.g. “ask about wait time and staff friendliness”. Your brand context is always included."
      >
        <Textarea
          id="rq-objective"
          rows={3}
          disabled={generate.isPending}
          {...register("objective")}
          aria-invalid={!!errors.objective}
        />
      </FormField>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={generate.isPending}>
          <Sparkles className="size-3.5" aria-hidden="true" />
          {generate.isPending ? "Generating…" : "Generate draft"}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" disabled={generate.isPending} onClick={onCancel}>
            Cancel
          </Button>
        )}
        {generate.isPending && (
          <span role="status" className="text-xs text-muted-foreground">
            Writing questions with AI — this can take up to a minute. Don&rsquo;t close this tab.
          </span>
        )}
      </div>
    </form>
  );
}
