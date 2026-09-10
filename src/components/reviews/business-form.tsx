"use client";

import { useRouter } from "next/navigation";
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
import { useCreateBusiness, useUpdateBusiness } from "@/hooks/review/useReviewBusinesses";
import type { BusinessResponse } from "@/types/review";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const schema = z.object({
  name: z.string().trim().min(1, "Give the business a name").max(255, "Keep the name under 255 characters"),
  description: z.string().trim().max(8000, "Keep the description under 8000 characters").optional().or(z.literal("")),
  niche: z.string().trim().max(120, "Keep the niche under 120 characters").optional().or(z.literal("")),
  niche_id: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || UUID_RE.test(v), "That doesn't look like a valid niche ID"),
});
type Values = z.infer<typeof schema>;

export function BusinessForm({
  mode,
  business,
  onCancelHref,
}: {
  mode: "create" | "edit";
  business?: BusinessResponse;
  onCancelHref: string;
}) {
  const router = useRouter();
  const create = useCreateBusiness();
  const update = useUpdateBusiness(business?.id ?? "");
  const mutation = mode === "create" ? create : update;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: business?.name ?? "",
      description: business?.description ?? "",
      niche: business?.niche ?? "",
      niche_id: business?.niche_id ?? "",
    },
  });

  const apiError = mutation.error instanceof ApiError ? mutation.error : null;
  const showBanner = apiError && apiError.status !== 422;

  function onSubmit(values: Values) {
    // Only send fields the API accepts; empty strings clear an optional field.
    const payload = {
      name: values.name.trim(),
      description: values.description?.trim() || undefined,
      niche: values.niche?.trim() || undefined,
      niche_id: values.niche_id?.trim() || undefined,
    };
    const run =
      mode === "create"
        ? create.mutateAsync(payload)
        : update.mutateAsync(payload);
    run
      .then((saved) => {
        router.push(`/reviews?business=${saved.id}`);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 422) applyApiFieldErrors(err, setError);
      });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {showBanner && <ErrorBanner message={reviewErrorMessage(apiError)} />}

      <FormField label="Business name" htmlFor="rb-name" error={errors.name?.message}>
        <Input id="rb-name" autoFocus autoComplete="off" {...register("name")} aria-invalid={!!errors.name} />
      </FormField>

      <FormField
        label="Description"
        htmlFor="rb-description"
        error={errors.description?.message}
        hint="Optional. What the business does — used to help write reviews."
      >
        <Textarea id="rb-description" rows={3} {...register("description")} aria-invalid={!!errors.description} />
      </FormField>

      <FormField
        label="Niche"
        htmlFor="rb-niche"
        error={errors.niche?.message}
        hint="Optional free text, e.g. “hair salon”."
      >
        <Input id="rb-niche" autoComplete="off" {...register("niche")} aria-invalid={!!errors.niche} />
      </FormField>

      <FormField
        label="Niche ID (advanced)"
        htmlFor="rb-niche-id"
        error={errors.niche_id?.message}
        hint="A niche picker is coming. Until then, the service adopt-list needs a niche ID — paste one here if support gave you one. BACKEND GAP-5: there is no catalog to browse yet."
      >
        <Input
          id="rb-niche-id"
          autoComplete="off"
          placeholder="00000000-0000-0000-0000-000000000000"
          {...register("niche_id")}
          aria-invalid={!!errors.niche_id}
        />
      </FormField>

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={isSubmitting || (mode === "edit" && !isDirty)}>
          {isSubmitting ? "Saving…" : mode === "create" ? "Create business" : "Save changes"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push(onCancelHref)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
