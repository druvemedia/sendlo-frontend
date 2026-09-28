"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { formatDateTime } from "@/components/gmb/format";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { GmbTimezoneSelect } from "@/components/gmb/timezone-select";
import { useGmbContext, useSaveGmbContext } from "@/hooks/gmb/useGmbContext";
import { buildContextUpdate, contextToFormValues, type ContextFormValues } from "@/lib/gmbContextForm";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type { GmbBusinessContext } from "@/types/gmb";

// The contract documents no length limits on these fields, so none are invented here — the backend
// stays the authority on what it accepts (a rejection comes back as a 422 and is shown on the field).
// GMB-10H-6: `time_zone` gets the same treatment — `GmbTimezoneSelect` is a closed-set combobox (it can
// only ever submit a real IANA name from its own list, see `gmbTimezone.ts`), so a second, hand-rolled
// membership check here would just be a duplicate of validation that already can't be bypassed through
// this UI; the backend's own `validate_time_zone` remains the one authority, exactly like every other
// field in this form.
const schema = z.object({
  business_name: z.string(),
  category: z.string(),
  description: z.string(),
  brand_tone: z.string(),
  language: z.string(),
  brand_instructions: z.string(),
  forbidden_topics: z.string(),
  preferred_phrases: z.string(),
  sign_off: z.string(),
  escalation_contact: z.string(),
  time_zone: z.string(),
});

const FIELD_NAMES = Object.keys(schema.shape);

/**
 * Business context editor for one location. Sendlo-owned data — Google profile fields are never
 * placed here. Saves are a partial merge: only the fields the user changed are sent, and a field
 * they emptied is sent as an explicit `null` (see `buildContextUpdate`).
 */
export function ContextForm({ locationId }: { locationId: string }) {
  const query = useGmbContext(locationId);

  if (query.isPending) return <GmbLoading rows={4} label="Loading business context" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  // `query.data === null` means nothing has been saved yet: an empty, editable form — not an error.
  return <ContextFormInner locationId={locationId} baseline={query.data} />;
}

function ContextFormInner({ locationId, baseline }: { locationId: string; baseline: GmbBusinessContext | null }) {
  const save = useSaveGmbContext(locationId);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    control,
    formState: { errors },
  } = useForm<ContextFormValues>({ resolver: zodResolver(schema), defaultValues: contextToFormValues(baseline) });

  const changes = buildContextUpdate(watch(), baseline);
  const hasChanges = Object.keys(changes).length > 0;

  // A failure shown as a banner: everything except a 422 whose field errors all landed on inputs.
  const [bannerError, setBannerError] = useState<unknown>(null);

  async function onSubmit(values: ContextFormValues) {
    const update = buildContextUpdate(values, baseline);
    if (Object.keys(update).length === 0) return; // never send an empty PUT
    setBannerError(null);
    try {
      const saved = await save.mutateAsync(update);
      reset(contextToFormValues(saved));
    } catch (err) {
      if (!applyGmbFieldErrors(err, setError, FIELD_NAMES)) setBannerError(err);
    }
  }

  const updatedAt = formatDateTime(baseline?.updated_at);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {baseline === null && (
        <p className="text-xs text-muted-foreground">
          Nothing saved for this location yet. Fill in what you like — every field is optional.
        </p>
      )}
      {bannerError != null && <ErrorBanner message={gmbErrorMessage(bannerError)} />}
      {save.isSuccess && !hasChanges && (
        <p className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-xs text-success" role="status">
          Business context saved.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Business name" htmlFor="gmb-ctx-name" error={errors.business_name?.message}>
          <Input id="gmb-ctx-name" autoComplete="off" {...register("business_name")} />
        </FormField>
        <FormField label="Category" htmlFor="gmb-ctx-category" error={errors.category?.message}>
          <Input id="gmb-ctx-category" autoComplete="off" {...register("category")} />
        </FormField>
      </div>

      <FormField label="Description" htmlFor="gmb-ctx-description" error={errors.description?.message}>
        <Textarea id="gmb-ctx-description" rows={3} {...register("description")} />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Brand tone"
          htmlFor="gmb-ctx-tone"
          error={errors.brand_tone?.message}
          hint="e.g. “warm, concise”"
        >
          <Input id="gmb-ctx-tone" autoComplete="off" {...register("brand_tone")} />
        </FormField>
        <FormField
          label="Language"
          htmlFor="gmb-ctx-language"
          error={errors.language?.message}
          hint="e.g. “en”. Clearing it removes your setting."
        >
          <Input id="gmb-ctx-language" autoComplete="off" {...register("language")} />
        </FormField>
      </div>

      <FormField label="Brand instructions" htmlFor="gmb-ctx-instructions" error={errors.brand_instructions?.message}>
        <Textarea id="gmb-ctx-instructions" rows={3} {...register("brand_instructions")} />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Forbidden topics"
          htmlFor="gmb-ctx-forbidden"
          error={errors.forbidden_topics?.message}
          hint="One per line."
        >
          <Textarea id="gmb-ctx-forbidden" rows={3} {...register("forbidden_topics")} />
        </FormField>
        <FormField
          label="Preferred phrases"
          htmlFor="gmb-ctx-phrases"
          error={errors.preferred_phrases?.message}
          hint="One per line."
        >
          <Textarea id="gmb-ctx-phrases" rows={3} {...register("preferred_phrases")} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Sign-off" htmlFor="gmb-ctx-signoff" error={errors.sign_off?.message}>
          <Input id="gmb-ctx-signoff" autoComplete="off" {...register("sign_off")} />
        </FormField>
        <FormField
          label="Escalation contact"
          htmlFor="gmb-ctx-escalation"
          error={errors.escalation_contact?.message}
        >
          <Input id="gmb-ctx-escalation" autoComplete="off" {...register("escalation_contact")} />
        </FormField>
      </div>

      <FormField
        label="Timezone"
        htmlFor="gmb-ctx-timezone"
        error={errors.time_zone?.message}
        hint="The default for new one-time schedules and recurring series at this location. Leave unset to pick a timezone every time instead."
      >
        <Controller
          control={control}
          name="time_zone"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <GmbTimezoneSelect
                  id="gmb-ctx-timezone"
                  value={field.value || null}
                  onChange={field.onChange}
                  ariaLabel="Business timezone"
                  disabled={save.isPending}
                  showBrowserSuggestion
                />
              </div>
              {field.value && (
                <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => field.onChange("")}>
                  Clear
                </Button>
              )}
            </div>
          )}
        />
      </FormField>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={save.isPending || !hasChanges}>
          {save.isPending ? "Saving…" : "Save business context"}
        </Button>
        {hasChanges && (
          <Button
            type="button"
            variant="ghost"
            disabled={save.isPending}
            onClick={() => {
              save.reset();
              setBannerError(null);
              reset(contextToFormValues(baseline));
            }}
          >
            Discard changes
          </Button>
        )}
        {updatedAt && <span className="text-xs text-muted-foreground">Last saved {updatedAt}</span>}
      </div>
    </form>
  );
}
