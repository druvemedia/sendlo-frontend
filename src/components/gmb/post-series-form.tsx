"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { GmbTimezoneSelect } from "@/components/gmb/timezone-select";
import { useGmbContext } from "@/hooks/gmb/useGmbContext";
import { useGmbServices } from "@/hooks/gmb/useGmbServices";
import { useCreatePostSeries, useUpdatePostSeries } from "@/hooks/gmb/useGmbPostSeries";
import { usePostAutomation } from "@/hooks/gmb/useGmbPostAutomation";
import { isPostConsentActive, isSeriesConsentConflict, postAutomationErrorMessage } from "@/lib/gmbPostAutomation";
import { ApiError } from "@/services/error";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import { CTA_ACTION_TYPES, CTA_LABELS, ctaRequiresUrl, type CtaChoice } from "@/lib/gmbPost";
import {
  DAY_INTERVAL_MAX,
  MAX_OCCURRENCES,
  RECURRENCE_MODE_LABELS,
  WEEKDAYS,
  WEEK_INTERVAL_MAX,
  WEEKDAY_LABELS,
  buildCreateInput,
  buildUpdateInput,
  seriesFormSchema,
  seriesToFormValues,
  type RecurrenceMode,
  type SeriesFormValues,
} from "@/lib/gmbPostSeries";
import type { GmbPostSeries, GmbPostSeriesFrequencyUnit } from "@/types/gmb";

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-input/30";

const RECURRENCE_MODES: RecurrenceMode[] = ["DAILY", "ALTERNATE", "WEEKLY", "CUSTOM"];

/**
 * The one reusable series create/edit form, in a Dialog — mirrors `post-schedule-dialog.tsx`'s own
 * architecture exactly (same always-mounted-for-its-close-animation convention, same lazy
 * `useGmbContext` gating, same 409-conflict presentation). Only the four backend-supported recurrence
 * shapes are ever reachable through this UI (contract: DAILY, ALTERNATE, weekly-on-weekdays, or CUSTOM
 * DAY 1–30 / WEEK 1–4 + weekdays) — there is no path to cron, monthly/yearly, or multiple-times-a-day.
 */
export function PostSeriesFormDialog({
  locationId,
  mode,
  series,
  open,
  onOpenChange,
  onSaved,
}: {
  locationId: string;
  mode: "create" | "edit";
  /** Required (and used for its `version`/current field values) in "edit" mode; ignored in "create". */
  series: GmbPostSeries | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the server's own returned series once a create/update succeeds — never a client-built
   * value. Create mode uses this to navigate to the new series' detail. */
  onSaved: (series: GmbPostSeries) => void;
}) {
  const context = useGmbContext(locationId, { enabled: mode === "create" && open });
  // GMB-11G: only to warn (never block) when Automatic has nothing to rotate through yet.
  const services = useGmbServices(locationId, { enabled: open });
  const create = useCreatePostSeries(locationId);
  const update = useUpdatePostSeries(series?.id ?? "");
  const mutation = mode === "create" ? create : update;
  // GMB-12H-2: whether AUTO may be OFFERED comes from the backend's post automation state only; the
  // backend still refuses AUTO (409) without consent, and that refusal is shown as such below.
  const postAutomation = usePostAutomation(locationId, { enabled: open });
  const consentActive = isPostConsentActive(postAutomation.data);
  const consentConflict = isSeriesConsentConflict(mutation.error);
  const conflict =
    mode === "edit" && update.isError && update.error instanceof ApiError && update.error.status === 409 && !consentConflict;

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = useForm<SeriesFormValues>({
    resolver: zodResolver(seriesFormSchema),
    defaultValues: seriesToFormValues(mode === "edit" ? series : null, null),
  });

  useEffect(() => {
    if (open) {
      mutation.reset();
      reset(seriesToFormValues(mode === "edit" ? series : null, context.data?.time_zone ?? null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (mode === "create" && open && context.data?.time_zone) {
      setValue("time_zone", context.data.time_zone, { shouldDirty: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context.data?.time_zone, open]);

  const values = watch();
  const unit: GmbPostSeriesFrequencyUnit = values.mode === "CUSTOM" ? values.custom_unit : values.mode === "WEEKLY" ? "WEEK" : "DAY";
  const showWeekdays = unit === "WEEK";
  const showCustomInterval = values.mode === "CUSTOM";

  async function onSubmit(formValues: SeriesFormValues) {
    try {
      const saved = mode === "create" ? await create.mutateAsync(buildCreateInput(formValues)) : await update.mutateAsync(buildUpdateInput(formValues, series as GmbPostSeries));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      applyGmbFieldErrors(err, setError, ["local_time", "time_zone", "start_date", "end_date", "max_occurrences", "topic", "cta_url"]);
      // Form input is deliberately left exactly as typed on any failure — 422 or 409 alike.
    }
  }

  const toggleWeekday = (day: (typeof WEEKDAYS)[number], checked: boolean, current: SeriesFormValues["weekdays"]) =>
    checked ? [...current, day] : current.filter((d) => d !== day);

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Create a recurring series" : "Edit recurring series"}</DialogTitle>
          <DialogDescription>
            {values.approval_mode === "AUTO"
              ? "Sendlo drafts a new post on this schedule — posts that pass the automatic checks are approved for you; anything else waits for your approval."
              : "Sendlo drafts a new post on this schedule — you approve every one before it publishes."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {conflict ? (
            <ErrorBanner message="This series changed since you opened this dialog. Close this dialog and check its current state before trying again." />
          ) : (
            mutation.isError && (
              <ErrorBanner message={consentConflict ? postAutomationErrorMessage(mutation.error) : gmbErrorMessage(mutation.error)} />
            )
          )}

          <fieldset className="space-y-3 rounded-xl border border-border p-3" disabled={mutation.isPending}>
            <legend className="px-1 text-xs font-semibold">Recurrence</legend>
            <Controller
              control={control}
              name="mode"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={field.onChange} aria-label="Recurrence mode">
                  {RECURRENCE_MODES.map((m) => (
                    <label key={m} className="flex items-center gap-2 text-sm">
                      <RadioGroupItem value={m} id={`gmb-series-mode-${m}`} />
                      {RECURRENCE_MODE_LABELS[m]}
                    </label>
                  ))}
                </RadioGroup>
              )}
            />

            {showCustomInterval && (
              <div className="grid grid-cols-2 gap-3 pl-1">
                <FormField label="Unit" htmlFor="gmb-series-custom-unit">
                  <select id="gmb-series-custom-unit" className={SELECT_CLASS} {...register("custom_unit")}>
                    <option value="DAY">Day(s)</option>
                    <option value="WEEK">Week(s)</option>
                  </select>
                </FormField>
                <FormField label="Interval" htmlFor="gmb-series-custom-interval" error={errors.custom_interval?.message}>
                  <Input
                    id="gmb-series-custom-interval"
                    type="number"
                    min={1}
                    max={values.custom_unit === "WEEK" ? WEEK_INTERVAL_MAX : DAY_INTERVAL_MAX}
                    step={1}
                    {...register("custom_interval")}
                  />
                </FormField>
              </div>
            )}

            {showWeekdays && (
              // A `<div>` is not a labelable element — `<label for>` (what `FormField` uses for a
              // single control) is the wrong association for a GROUP of checkboxes. `fieldset`/`legend`
              // is the correct semantic pairing here, same as this form's own top-level sections.
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">Days of the week</legend>
                <div className="flex flex-wrap gap-3">
                  <Controller
                    control={control}
                    name="weekdays"
                    render={({ field }) => (
                      <>
                        {WEEKDAYS.map((day) => (
                          <label key={day} className="flex items-center gap-1.5 text-sm">
                            <Checkbox
                              checked={field.value.includes(day)}
                              onCheckedChange={(checked) => field.onChange(toggleWeekday(day, checked === true, field.value))}
                            />
                            {WEEKDAY_LABELS[day]}
                          </label>
                        ))}
                      </>
                    )}
                  />
                </div>
                {errors.weekdays?.message && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.weekdays.message}
                  </p>
                )}
              </fieldset>
            )}

            <FormField label="Time" htmlFor="gmb-series-time" error={errors.local_time?.message}>
              <Input id="gmb-series-time" type="time" {...register("local_time")} />
            </FormField>

            <FormField label="Timezone" htmlFor="gmb-series-timezone" error={errors.time_zone?.message}>
              <Controller
                control={control}
                name="time_zone"
                render={({ field }) => (
                  <GmbTimezoneSelect
                    id="gmb-series-timezone"
                    value={field.value || null}
                    onChange={field.onChange}
                    ariaLabel="Series timezone"
                    disabled={mutation.isPending}
                    showBrowserSuggestion
                  />
                )}
              />
            </FormField>

            <FormField
              label="Start date"
              htmlFor="gmb-series-start"
              error={errors.start_date?.message}
              hint={mode === "edit" ? "The start date can't be changed once a series exists." : undefined}
            >
              <Input id="gmb-series-start" type="date" disabled={mode === "edit" || mutation.isPending} {...register("start_date")} />
            </FormField>
          </fieldset>

          <fieldset className="space-y-3 rounded-xl border border-border p-3" disabled={mutation.isPending}>
            <legend className="px-1 text-xs font-semibold">When it ends</legend>
            <Controller
              control={control}
              name="end_mode"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={field.onChange} aria-label="End condition">
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="NEVER" id="gmb-series-end-never" />
                    Never
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="END_DATE" id="gmb-series-end-date-radio" />
                    On a specific date
                  </label>
                  {values.end_mode === "END_DATE" && (
                    <div className="pl-6">
                      <FormField label="End date" htmlFor="gmb-series-end-date" error={errors.end_date?.message}>
                        <Input id="gmb-series-end-date" type="date" {...register("end_date")} />
                      </FormField>
                    </div>
                  )}
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="MAX_OCCURRENCES" id="gmb-series-end-count-radio" />
                    After a number of posts
                  </label>
                  {values.end_mode === "MAX_OCCURRENCES" && (
                    <div className="pl-6">
                      <FormField label="Number of posts" htmlFor="gmb-series-max-occurrences" error={errors.max_occurrences?.message}>
                        <Input id="gmb-series-max-occurrences" type="number" min={1} max={MAX_OCCURRENCES} step={1} {...register("max_occurrences")} />
                      </FormField>
                    </div>
                  )}
                </RadioGroup>
              )}
            />
          </fieldset>

          <fieldset className="space-y-3 rounded-xl border border-border p-3" disabled={mutation.isPending}>
            <legend className="px-1 text-xs font-semibold">What each post is about</legend>
            <FormField
              label="Topic"
              htmlFor="gmb-series-topic-mode"
              hint="Automatic rotates through your services; Manual uses the same topic every time — Sendlo still writes fresh text for each post."
            >
              <Controller
                control={control}
                name="topic_mode"
                render={({ field }) => (
                  <select id="gmb-series-topic-mode" className={SELECT_CLASS} value={field.value} onChange={(e) => field.onChange(e.target.value)}>
                    <option value="AUTO">Automatic</option>
                    <option value="MANUAL">Manual</option>
                  </select>
                )}
              />
            </FormField>

            {values.topic_mode === "AUTO" && services.data?.eligible_for_auto_count === 0 && (
              <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                This series is set to Automatic, but this location has no services yet. Add services or choose a manual
                topic.
              </p>
            )}

            {values.topic_mode === "MANUAL" && (
              <FormField label="Manual topic" htmlFor="gmb-series-topic" error={errors.topic?.message}>
                <Input id="gmb-series-topic" autoComplete="off" {...register("topic")} />
              </FormField>
            )}

            <FormField label="Details" htmlFor="gmb-series-details" error={errors.details?.message} hint="Optional. Anything the AI should mention in every post.">
              <Textarea id="gmb-series-details" rows={3} {...register("details")} />
            </FormField>

            <FormField label="CTA text" htmlFor="gmb-series-cta-text" error={errors.cta_text?.message} hint="Optional free text, separate from the button below.">
              <Input id="gmb-series-cta-text" autoComplete="off" {...register("cta_text")} />
            </FormField>

            <FormField label="Button" htmlFor="gmb-series-cta-type">
              <Controller
                control={control}
                name="cta_action_type"
                render={({ field }) => (
                  <select
                    id="gmb-series-cta-type"
                    className={SELECT_CLASS}
                    value={field.value}
                    onChange={(e) => {
                      const next = e.target.value as CtaChoice;
                      field.onChange(next);
                      if (!ctaRequiresUrl(next)) setValue("cta_url", "");
                    }}
                  >
                    <option value="NONE">No button</option>
                    {CTA_ACTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CTA_LABELS[t]}
                      </option>
                    ))}
                  </select>
                )}
              />
            </FormField>

            {ctaRequiresUrl(values.cta_action_type) && (
              <FormField label="Button link" htmlFor="gmb-series-cta-url" error={errors.cta_url?.message}>
                <Input id="gmb-series-cta-url" inputMode="url" placeholder="https://" autoComplete="off" {...register("cta_url")} />
              </FormField>
            )}
          </fieldset>

          <fieldset className="space-y-2 rounded-xl border border-border p-3" disabled={mutation.isPending}>
            <legend className="px-1 text-xs font-semibold">Approval</legend>
            <Controller
              control={control}
              name="approval_mode"
              render={({ field }) => {
                // Turning AUTO ON needs active consent (per the backend); turning it OFF is always allowed.
                const canChoose = field.value === "AUTO" || consentActive;
                return (
                  <label className="flex items-start gap-2 text-sm">
                    <Checkbox
                      id="gmb-series-approval-auto"
                      checked={field.value === "AUTO"}
                      disabled={!canChoose || mutation.isPending}
                      onCheckedChange={(checked) => field.onChange(checked === true ? "AUTO" : "MANUAL")}
                    />
                    <span>Approve posts in this series automatically</span>
                  </label>
                );
              }}
            />
            {values.approval_mode === "AUTO" ? (
              <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                Automatic approval will allow future recurring posts in this series to publish without your manual approval,
                at their scheduled times, when they pass the automatic checks. Anything else waits for your review.
              </p>
            ) : mode === "edit" && series?.approval_mode === "AUTO" ? (
              <p role="note" className="text-xs text-muted-foreground">
                Saving returns this series&apos; automatically approved posts that haven&apos;t been published yet to your review.
              </p>
            ) : (
              !consentActive && (
                <p role="note" className="text-xs text-muted-foreground">
                  {postAutomation.isPending
                    ? "Checking whether automatic approval is available…"
                    : "Automatic approval isn't available for this location. Give consent in the location's settings first."}
                </p>
              )
            )}
          </fieldset>

          <DialogFooter>
            <Button type="submit" size="sm" disabled={mutation.isPending || conflict}>
              {mutation.isPending ? (mode === "create" ? "Creating…" : "Saving…") : mode === "create" ? "Create series" : "Save changes"}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
