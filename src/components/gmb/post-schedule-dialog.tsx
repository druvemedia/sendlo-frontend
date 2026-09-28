"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { GmbTimezoneSelect } from "@/components/gmb/timezone-select";
import { useGmbContext } from "@/hooks/gmb/useGmbContext";
import { useCreateSchedule, useReschedule } from "@/hooks/gmb/useGmbSchedule";
import { ApiError } from "@/services/error";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { advisoryScheduleHint, buildRescheduleInput, buildScheduleInput, scheduleFormSchema, scheduleToFormValues, type ScheduleFormValues } from "@/lib/gmbSchedule";
import { timezoneLabel } from "@/lib/gmbTimezone";
import type { GmbPostSchedule } from "@/types/gmb";

/**
 * The one reusable one-time-schedule dialog, in either mode. Scheduling requires the post to already be
 * APPROVED (contract: `gmb_post_schedule_service.py::_validated_intent`) — this component never asks
 * whether that's true, `post-schedule.tsx` only renders it when its own eligibility check already says
 * so. On success it does nothing but close itself: `useCreateSchedule`/`useReschedule` (from
 * `useGmbSchedule.ts`) already merge the returned schedule into the post cache — no second write, no
 * refetch, here.
 */
export function PostScheduleDialog({
  postId,
  locationId,
  mode,
  schedule,
  open,
  onOpenChange,
}: {
  postId: string;
  locationId: string;
  mode: "create" | "reschedule";
  /** The CURRENT schedule — required (and used for its `version`) in "reschedule" mode; ignored in
   * "create" mode (a post being newly scheduled has none). */
  schedule: GmbPostSchedule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // Only "create" mode ever uses the business context's default timezone (reschedule always starts
  // from the existing schedule's own zone) — and only once actually opened, so an always-mounted-but-
  // unopened dialog (kept mounted for its own close animation, matching this app's `Dialog` convention)
  // never fires an eager, unused GET.
  const context = useGmbContext(locationId, { enabled: mode === "create" && open });
  const create = useCreateSchedule(postId);
  const reschedule = useReschedule(postId);
  const mutation = mode === "create" ? create : reschedule;
  const [conflict, setConflict] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, dirtyFields },
  } = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: scheduleToFormValues(mode === "reschedule" ? schedule : null, null),
  });

  // Every time the dialog is (re)opened, start from a clean slate — a previous open's stale error/dirty
  // state (or a schedule that has since changed) must never leak into the next one.
  useEffect(() => {
    if (open) {
      setConflict(false);
      mutation.reset();
      reset(scheduleToFormValues(mode === "reschedule" ? schedule : null, context.data?.time_zone ?? null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Create mode's timezone default depends on the business context, which may still be loading (or not
  // yet fetched at all) at the moment the dialog opens — fill it in once it arrives, but only if the
  // owner hasn't already picked one themselves.
  useEffect(() => {
    if (mode === "create" && open && context.data?.time_zone && !dirtyFields.time_zone) {
      setValue("time_zone", context.data.time_zone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context.data?.time_zone, open]);

  const date = watch("date");
  const time = watch("time");
  const timeZone = watch("time_zone");
  const hint = advisoryScheduleHint(date, time);

  async function onSubmit(values: ScheduleFormValues) {
    setConflict(false);
    try {
      if (mode === "create") {
        await create.mutateAsync(buildScheduleInput(values));
      } else {
        await reschedule.mutateAsync(buildRescheduleInput(values, schedule?.version ?? 0));
      }
      onOpenChange(false);
    } catch (err) {
      // `useGmbSchedule.ts`'s own onError already resynced the post cache in the background on a 409 —
      // this only decides what THIS dialog shows; it never retries the same (now-stale) values itself.
      if (err instanceof ApiError && err.status === 409) setConflict(true);
      // Form values are deliberately left exactly as typed either way (a 422 or a 409 alike) — see this
      // component's own header and the phase brief's "preserve entered form values" requirement.
    }
  }

  const title = mode === "create" ? "Schedule this post" : "Reschedule this post";
  const submitLabel = mode === "create" ? "Schedule" : "Reschedule";
  const pendingLabel = mode === "create" ? "Scheduling…" : "Rescheduling…";

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Choose the local date, time and timezone to publish this post. Sendlo sends nothing to Google until then.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {conflict && (
            <ErrorBanner message="This post's schedule changed since you opened this dialog. Close this dialog and check its current state before trying again." />
          )}
          {!conflict && mutation.isError && <ErrorBanner message={gmbErrorMessage(mutation.error)} />}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" htmlFor="gmb-schedule-date" error={errors.date?.message}>
              <Input id="gmb-schedule-date" type="date" disabled={mutation.isPending} {...register("date")} />
            </FormField>
            <FormField label="Time" htmlFor="gmb-schedule-time" error={errors.time?.message}>
              <Input id="gmb-schedule-time" type="time" disabled={mutation.isPending} {...register("time")} />
            </FormField>
          </div>

          <FormField label="Timezone" htmlFor="gmb-schedule-timezone" error={errors.time_zone?.message}>
            <GmbTimezoneSelect
              id="gmb-schedule-timezone"
              value={timeZone || null}
              onChange={(zone) => setValue("time_zone", zone, { shouldDirty: true, shouldValidate: true })}
              ariaLabel="Schedule timezone"
              disabled={mutation.isPending}
              showBrowserSuggestion
            />
          </FormField>

          {hint && (
            <p role="status" className="text-xs text-muted-foreground">
              {hint}
            </p>
          )}

          {date && time && timeZone && (
            <p className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
              Scheduling for <span className="font-medium text-foreground">{date} at {time}</span>,{" "}
              <span className="font-medium text-foreground">{timezoneLabel(timeZone)}</span>.
            </p>
          )}

          <DialogFooter>
            <Button type="submit" size="sm" disabled={mutation.isPending || conflict}>
              {mutation.isPending ? pendingLabel : submitLabel}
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
