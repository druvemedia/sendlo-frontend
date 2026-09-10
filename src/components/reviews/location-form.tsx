"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { ApiError } from "@/services/error";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { useCreateLocation, useUpdateLocation } from "@/hooks/review/useReviewLocations";
import type { LocationResponse } from "@/types/review";

const urlish = z
  .string()
  .trim()
  .max(2048, "Keep the URL under 2048 characters")
  .optional()
  .or(z.literal(""))
  .refine((v) => !v || /^https?:\/\//i.test(v), "Enter a full URL starting with http:// or https://");

const schema = z.object({
  name: z.string().trim().min(1, "Give the location a name").max(255, "Keep the name under 255 characters"),
  address: z.string().trim().max(1024, "Keep the address under 1024 characters").optional().or(z.literal("")),
  area_served: z.string().trim().max(255, "Keep this under 255 characters").optional().or(z.literal("")),
  google_review_url: urlish,
});
type Values = z.infer<typeof schema>;

export function LocationForm({
  businessId,
  location,
  onSaved,
  onCancel,
}: {
  businessId: string;
  location?: LocationResponse;
  onSaved: (result: LocationResponse) => void;
  onCancel: () => void;
}) {
  const create = useCreateLocation(businessId);
  const update = useUpdateLocation(businessId, location?.id ?? "");
  const mode = location ? "edit" : "create";
  const mutation = location ? update : create;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: location?.name ?? "",
      address: location?.address ?? "",
      area_served: location?.area_served ?? "",
      google_review_url: location?.google_review_url ?? "",
    },
  });

  const apiError = mutation.error instanceof ApiError ? mutation.error : null;

  function onSubmit(values: Values) {
    const payload = {
      name: values.name.trim(),
      address: values.address?.trim() || undefined,
      area_served: values.area_served?.trim() || undefined,
      google_review_url: values.google_review_url?.trim() || undefined,
    };
    (location ? update.mutateAsync(payload) : create.mutateAsync(payload))
      .then(onSaved)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 422) applyApiFieldErrors(err, setError);
      });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {apiError && apiError.status !== 422 && <ErrorBanner message={reviewErrorMessage(apiError)} />}

      <FormField label="Location name" htmlFor="rl-name" error={errors.name?.message}>
        <Input id="rl-name" autoFocus autoComplete="off" {...register("name")} aria-invalid={!!errors.name} />
      </FormField>
      <FormField label="Address" htmlFor="rl-address" error={errors.address?.message} hint="Optional.">
        <Textarea id="rl-address" rows={2} {...register("address")} aria-invalid={!!errors.address} />
      </FormField>
      <FormField
        label="Area served"
        htmlFor="rl-area"
        error={errors.area_served?.message}
        hint="Optional, e.g. “North London”. Shown to customers on the review page."
      >
        <Input id="rl-area" autoComplete="off" {...register("area_served")} aria-invalid={!!errors.area_served} />
      </FormField>
      <FormField
        label="Default Google review URL"
        htmlFor="rl-google"
        error={errors.google_review_url?.message}
        hint="Optional. Campaigns can override this. Where customers are sent to leave a Google review."
      >
        <Input
          id="rl-google"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://g.page/r/…"
          {...register("google_review_url")}
          aria-invalid={!!errors.google_review_url}
        />
      </FormField>

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" size="sm" disabled={isSubmitting || (mode === "edit" && !isDirty)}>
          {isSubmitting ? "Saving…" : mode === "create" ? "Add location" : "Save changes"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
