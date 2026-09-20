"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { useGmbAutomation, useSaveGmbAutomation } from "@/hooks/gmb/useGmbAutomation";
import {
  GMB_AUTOMATION_DEFAULTS,
  GMB_RATING_MAX,
  GMB_RATING_MIN,
  buildAutomationInput,
  isDefaultAutomation,
  sameAutomation,
  settingsToFormValues,
  type AutomationFormValues,
} from "@/lib/gmbAutomation";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type { GmbAutomationSettings, GmbAutomationSettingsInput } from "@/types/gmb";

const ratingMessage = `Enter a whole number from ${GMB_RATING_MIN} to ${GMB_RATING_MAX}.`;
const rating = z.number({ error: ratingMessage }).int(ratingMessage).min(GMB_RATING_MIN, ratingMessage).max(GMB_RATING_MAX, ratingMessage);

// Mirrors the contract's documented validation: integers 1–5 and min <= max. The backend still decides.
const schema = z
  .object({
    enabled: z.boolean(),
    auto_reply_min_rating: rating,
    auto_reply_max_rating: rating,
  })
  .refine((v) => v.auto_reply_min_rating <= v.auto_reply_max_rating, {
    path: ["auto_reply_max_rating"],
    message: "Maximum rating can't be lower than the minimum.",
  });

const FIELD_NAMES = ["enabled", "auto_reply_min_rating", "auto_reply_max_rating"] as const;
// The API calls the toggle `status`; the form models it as a boolean named `enabled`.
const FIELD_MAP = { status: "enabled" };

/** Review-reply automation settings for one location. */
export function AutomationForm({ locationId }: { locationId: string }) {
  const query = useGmbAutomation(locationId);

  if (query.isPending) return <GmbLoading rows={2} label="Loading automation settings" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  return <AutomationFormInner locationId={locationId} settings={query.data} />;
}

function AutomationFormInner({ locationId, settings }: { locationId: string; settings: GmbAutomationSettings }) {
  const save = useSaveGmbAutomation(locationId);
  const [bannerError, setBannerError] = useState<unknown>(null);
  const [pendingReset, setPendingReset] = useState<GmbAutomationSettingsInput | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<AutomationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: settingsToFormValues(settings),
  });

  // Changed = the complete intended state differs from what the server has. NaN (an emptied number
  // box) never equals a number, so it counts as changed and is then rejected by validation.
  const changed = !sameAutomation(buildAutomationInput(watch()), settings);

  async function send(input: GmbAutomationSettingsInput) {
    setBannerError(null);
    try {
      const saved = await save.mutateAsync(input);
      reset(settingsToFormValues(saved));
    } catch (err) {
      if (!applyGmbFieldErrors(err, setError, FIELD_NAMES, FIELD_MAP)) setBannerError(err);
    }
  }

  function onSubmit(values: AutomationFormValues) {
    const input = buildAutomationInput(values);
    if (sameAutomation(input, settings)) return; // nothing to save
    // The complete state equals the server defaults — indistinguishable from an accidental reset —
    // so confirm before sending. Ordinary saves go straight through.
    if (isDefaultAutomation(input)) {
      setPendingReset(input);
      return;
    }
    void send(input);
  }

  return (
    <>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {bannerError != null && <ErrorBanner message={gmbErrorMessage(bannerError)} />}
        {save.isSuccess && !changed && (
          <p className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-xs text-success" role="status">
            Automation settings saved.
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor="gmb-auto-enabled" className="flex cursor-pointer items-start gap-3 text-sm">
            <Controller
              control={control}
              name="enabled"
              render={({ field }) => (
                <Checkbox
                  id="gmb-auto-enabled"
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  className="mt-0.5"
                />
              )}
            />
            <span>
              <span className="font-medium text-foreground">Automation enabled</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Turn review-reply automation on or off for this location.
              </span>
            </span>
          </label>
          {errors.enabled?.message && (
            <p className="text-xs text-destructive" role="alert">
              {errors.enabled.message}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Minimum rating"
            htmlFor="gmb-auto-min"
            error={errors.auto_reply_min_rating?.message}
            hint={`Stars, ${GMB_RATING_MIN}–${GMB_RATING_MAX}.`}
          >
            <Input
              id="gmb-auto-min"
              type="number"
              inputMode="numeric"
              min={GMB_RATING_MIN}
              max={GMB_RATING_MAX}
              step={1}
              {...register("auto_reply_min_rating", { valueAsNumber: true })}
            />
          </FormField>
          <FormField
            label="Maximum rating"
            htmlFor="gmb-auto-max"
            error={errors.auto_reply_max_rating?.message}
            hint={`Stars, ${GMB_RATING_MIN}–${GMB_RATING_MAX}.`}
          >
            <Input
              id="gmb-auto-max"
              type="number"
              inputMode="numeric"
              min={GMB_RATING_MIN}
              max={GMB_RATING_MAX}
              step={1}
              {...register("auto_reply_max_rating", { valueAsNumber: true })}
            />
          </FormField>
        </div>
        <p className="text-xs text-muted-foreground">
          The star-rating range these settings apply to. Saving always sends all three settings together.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={save.isPending || !changed}>
            {save.isPending ? "Saving…" : "Save automation settings"}
          </Button>
          {changed && (
            <Button
              type="button"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => {
                save.reset();
                setBannerError(null);
                reset(settingsToFormValues(settings));
              }}
            >
              Discard changes
            </Button>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={pendingReset !== null}
        onOpenChange={(open) => {
          if (!open && !save.isPending) setPendingReset(null);
        }}
        title="Reset to default settings?"
        description={
          <>
            These values match Sendlo&apos;s defaults (automation enabled, {GMB_AUTOMATION_DEFAULTS.auto_reply_min_rating}
            –{GMB_AUTOMATION_DEFAULTS.auto_reply_max_rating} stars) and will replace your current settings.
          </>
        }
        confirmLabel="Reset to defaults"
        loading={save.isPending}
        onConfirm={() => {
          const input = pendingReset;
          if (!input) return;
          void send(input).finally(() => setPendingReset(null));
        }}
      />
    </>
  );
}
