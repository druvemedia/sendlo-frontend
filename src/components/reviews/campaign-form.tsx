"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { ApiError } from "@/services/error";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { cn } from "@/lib/utils";
import { useCreateCampaign, useUpdateCampaign } from "@/hooks/review/useReviewCampaigns";
import type { CampaignResponse, CampaignType } from "@/types/review";

export const CAMPAIGN_TYPES: { value: CampaignType; label: string }[] = [
  { value: "RECEPTION", label: "Reception" },
  { value: "BILLING", label: "Billing" },
  { value: "STAFF", label: "Staff" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "OTHER", label: "Other" },
];

const schema = z.object({
  name: z.string().trim().min(1, "Give the campaign a name").max(255, "Keep the name under 255 characters"),
  campaign_type: z.enum(["RECEPTION", "BILLING", "STAFF", "WHATSAPP", "OTHER"]),
  google_review_url: z
    .string()
    .trim()
    .max(2048, "Keep the URL under 2048 characters")
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || /^https?:\/\//i.test(v), "Enter a full URL starting with http:// or https://"),
});
type Values = z.infer<typeof schema>;

export function CampaignForm({
  locationId,
  campaign,
  onSaved,
  onCancel,
}: {
  locationId: string;
  campaign?: CampaignResponse;
  onSaved: (result: CampaignResponse) => void;
  onCancel: () => void;
}) {
  const create = useCreateCampaign(locationId);
  const update = useUpdateCampaign(locationId, campaign?.id ?? "");
  const mode = campaign ? "edit" : "create";
  const mutation = campaign ? update : create;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: campaign?.name ?? "",
      campaign_type: campaign?.campaign_type ?? "OTHER",
      google_review_url: campaign?.google_review_url ?? "",
    },
  });

  const apiError = mutation.error instanceof ApiError ? mutation.error : null;

  function onSubmit(values: Values) {
    const payload = {
      name: values.name.trim(),
      campaign_type: values.campaign_type,
      google_review_url: values.google_review_url?.trim() || undefined,
    };
    (campaign ? update.mutateAsync(payload) : create.mutateAsync(payload))
      .then(onSaved)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 422) applyApiFieldErrors(err, setError);
      });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {apiError && apiError.status !== 422 && <ErrorBanner message={reviewErrorMessage(apiError)} />}

      <FormField label="Campaign name" htmlFor="rc-name" error={errors.name?.message}>
        <Input id="rc-name" autoFocus autoComplete="off" {...register("name")} aria-invalid={!!errors.name} />
      </FormField>

      <FormField
        label="Placement"
        htmlFor="rc-type"
        error={errors.campaign_type?.message}
        hint="Where this QR / link lives. A reporting label only — it doesn’t change the review flow."
      >
        <select
          id="rc-type"
          {...register("campaign_type")}
          className={cn(
            "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none transition-colors",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30",
          )}
        >
          {CAMPAIGN_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </FormField>

      <FormField
        label="Google review URL override"
        htmlFor="rc-google"
        error={errors.google_review_url?.message}
        hint="Optional. Falls back to the location’s Google URL when left blank."
      >
        <Input
          id="rc-google"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://g.page/r/…"
          {...register("google_review_url")}
          aria-invalid={!!errors.google_review_url}
        />
      </FormField>

      {/* GAP-7: `settings` is an undocumented free dict — no schema, so no editor. */}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" size="sm" disabled={isSubmitting || (mode === "edit" && !isDirty)}>
          {isSubmitting ? "Saving…" : mode === "create" ? "Create campaign" : "Save changes"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
