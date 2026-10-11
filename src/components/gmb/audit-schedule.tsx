"use client";

import { useState } from "react";
import { CalendarClock, Loader2, Pause, Play, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { formatDateTime } from "@/components/gmb/format";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { GmbTimezoneSelect } from "@/components/gmb/timezone-select";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useAuditScheduleMutation, useGmbAuditSchedule, useGmbAuditScheduleOptions } from "@/hooks/gmb/useGmbAuditSchedule";
import {
  SCHEDULE_INTERVAL_LABELS,
  WEEKDAY_LABELS,
  lastRunText,
  pauseReasonText,
  scheduleErrorMessage,
  scheduleLocalText,
} from "@/lib/gmbActions";
import { browserTimeZone } from "@/lib/gmbTimezone";
import { ApiError } from "@/services/error";
import type {
  GmbAuditSchedule,
  GmbAuditScheduleInput,
  GmbAuditScheduleInterval,
  GmbAuditScheduleOptions,
  GmbAuditScheduleWeekday,
  GmbLocation,
} from "@/types/gmb";

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";
const WEEKDAYS: GmbAuditScheduleWeekday[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

/**
 * GMB-AUDIT-5: the location's recurring audit (Deep audit start screen). Each run is an ordinary audit — it reads
 * the profile from Google and never changes it — and appears in the audit history labelled "Scheduled". Times are
 * set and shown in the schedule's own IANA time zone, never silently in the browser's.
 */
export function AuditScheduleCard({
  location,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  location: GmbLocation;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const options = useGmbAuditScheduleOptions();
  const schedule = useGmbAuditSchedule(location.id);

  return (
    <section aria-labelledby="gmb-audit-schedule" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary" aria-hidden="true">
          <CalendarClock className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 id="gmb-audit-schedule" className="text-[15px] font-semibold tracking-tight">
            Recurring audits
          </h3>
          <p className="text-sm text-muted-foreground">
            Re-check this profile automatically and keep your Action Center up to date.
          </p>
        </div>
      </div>
      <div className="mt-3" aria-live="polite">
        {options.isPending || schedule.isPending ? (
          <GmbLoading rows={2} label="Loading recurring audit" />
        ) : options.isError || schedule.isError ? (
          <GmbErrorState
            error={options.error ?? schedule.error}
            onRetry={() => {
              void options.refetch();
              void schedule.refetch();
            }}
          />
        ) : schedule.data ? (
          <ScheduleDetails
            schedule={schedule.data}
            options={options.data}
            locationId={location.id}
            onReconnect={onReconnect}
            onRefreshLocations={onRefreshLocations}
            refreshing={refreshing}
          />
        ) : options.data.schedules_enabled ? (
          <CreateSchedule options={options.data} locationId={location.id} onReconnect={onReconnect}
            onRefreshLocations={onRefreshLocations} refreshing={refreshing} />
        ) : (
          <p className="text-sm text-muted-foreground">Recurring audits aren&apos;t available yet. You can still run an audit any time.</p>
        )}
      </div>
    </section>
  );
}

function usageText(runs: number, usesAi: boolean): string {
  return (
    `About ${runs} audit${runs === 1 ? "" : "s"} a month for this location. Each one reads your profile from Google` +
    (usesAi ? " and uses AI to write the summary" : "") +
    ". Nothing on your profile is changed."
  );
}

function CreateSchedule({
  options,
  locationId,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  options: GmbAuditScheduleOptions;
  locationId: string;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const [open, setOpen] = useState(false);
  const mutation = useAuditScheduleMutation(locationId);
  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Set up recurring audits
      </Button>
    );
  }
  return (
    <ScheduleForm
      options={options}
      submitLabel="Turn on recurring audits"
      pending={mutation.isPending}
      error={mutation.error}
      onReconnect={onReconnect}
      onRefreshLocations={onRefreshLocations}
      refreshing={refreshing}
      onCancel={() => {
        mutation.reset();
        setOpen(false);
      }}
      onSubmit={(input) => mutation.mutate({ kind: "create", input })}
    />
  );
}

function ScheduleForm({
  options,
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  options: GmbAuditScheduleOptions | undefined;
  initial?: GmbAuditSchedule;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (input: GmbAuditScheduleInput) => void;
  onCancel: () => void;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const [interval, setIntervalWeeks] = useState<GmbAuditScheduleInterval>(initial?.interval_weeks ?? 1);
  const [weekday, setWeekday] = useState<GmbAuditScheduleWeekday>(initial?.weekday ?? "MON");
  const [time, setTime] = useState(initial?.local_time ?? "09:00");
  const [zone, setZone] = useState<string | null>(initial?.time_zone ?? browserTimeZone());
  const [touched, setTouched] = useState(false);
  const timeValid = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const zoneValid = !!zone;
  const runs = options?.intervals.find((i) => i.interval_weeks === interval)?.estimated_runs_per_month;
  const code = error instanceof ApiError ? error.code : undefined;

  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (timeValid && zone) onSubmit({ interval_weeks: interval, weekday, local_time: time, time_zone: zone });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span>How often</span>
          <select className={SELECT_CLASS} value={interval} onChange={(e) => setIntervalWeeks(Number(e.target.value) as GmbAuditScheduleInterval)}>
            {([1, 2, 4] as GmbAuditScheduleInterval[]).map((w) => (
              <option key={w} value={w}>
                {SCHEDULE_INTERVAL_LABELS[w]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Day</span>
          <select className={SELECT_CLASS} value={weekday} onChange={(e) => setWeekday(e.target.value as GmbAuditScheduleWeekday)}>
            {WEEKDAYS.map((d) => (
              <option key={d} value={d}>
                {WEEKDAY_LABELS[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Time</span>
          <input
            type="time"
            className={SELECT_CLASS}
            value={time}
            aria-invalid={touched && !timeValid}
            aria-describedby={touched && !timeValid ? "gmb-schedule-time-error" : undefined}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
      </div>
      {touched && !timeValid && (
        <p id="gmb-schedule-time-error" className="text-xs text-destructive">
          Enter a time as HH:MM.
        </p>
      )}
      <div className="space-y-1 text-sm">
        <span id="gmb-schedule-zone-label">Time zone</span>
        <GmbTimezoneSelect value={zone} onChange={setZone} ariaLabel="Recurring audit time zone" showBrowserSuggestion />
        {touched && !zoneValid && <p className="text-xs text-destructive">Choose the time zone the time is in.</p>}
      </div>
      {runs !== undefined && <p className="text-xs text-muted-foreground">{usageText(runs, !!options?.uses_ai)}</p>}
      {error != null && (
        <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-3">
          <p className="text-sm text-destructive">{scheduleErrorMessage(error)}</p>
          {code === "ACCOUNT_DISCONNECTED" && (
            <Button size="sm" variant="outline" className="mt-2" onClick={onReconnect}>
              Reconnect Google
            </Button>
          )}
          {code === "LOCATION_CONTENT_EXPIRED" && (
            <Button size="sm" variant="outline" className="mt-2" disabled={refreshing} onClick={onRefreshLocations}>
              <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {refreshing ? "Refreshing…" : "Refresh locations"}
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" type="submit" disabled={pending}>
          {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          {pending ? "Saving…" : submitLabel}
        </Button>
        <Button size="sm" type="button" variant="ghost" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: "On", className: "bg-success/15 text-emerald-800 dark:text-success" },
  PAUSED: { label: "Paused", className: "bg-warning/15 text-amber-800 dark:text-warning" },
};

function ScheduleDetails({
  schedule,
  options,
  locationId,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  schedule: GmbAuditSchedule;
  options: GmbAuditScheduleOptions | undefined;
  locationId: string;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const { go } = useGmbParams();
  const mutation = useAuditScheduleMutation(locationId);
  const [editing, setEditing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const badge = STATUS_BADGE[schedule.status];
  const next = scheduleLocalText(schedule.next_run_local, schedule.time_zone);
  const lastAt = formatDateTime(schedule.last_run_at);
  const run = (kind: "pause" | "resume" | "cancel", done: string) => {
    setFeedback(null);
    mutation.mutate({ kind, schedule }, { onSuccess: () => setFeedback(done), onSettled: () => setConfirmCancel(false) });
  };

  if (editing) {
    return (
      <ScheduleForm
        options={options}
        initial={schedule}
        submitLabel="Save schedule"
        pending={mutation.isPending}
        error={mutation.error}
        onReconnect={onReconnect}
        onRefreshLocations={onRefreshLocations}
        refreshing={refreshing}
        onCancel={() => {
          mutation.reset();
          setEditing(false);
        }}
        onSubmit={(input) =>
          mutation.mutate(
            { kind: "update", schedule, input },
            { onSuccess: () => { setEditing(false); setFeedback("Schedule saved."); } },
          )
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {badge && (
          <Badge variant="secondary" className={badge.className}>
            {badge.label}
          </Badge>
        )}
        <p className="text-sm font-medium">
          {SCHEDULE_INTERVAL_LABELS[schedule.interval_weeks]} on {WEEKDAY_LABELS[schedule.weekday]} at {schedule.local_time}{" "}
          <span className="font-normal text-muted-foreground">({schedule.time_zone})</span>
        </p>
      </div>
      {schedule.status === "PAUSED" && <p className="text-sm text-amber-800 dark:text-warning">{pauseReasonText(schedule.paused_reason)}</p>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Next audit</dt>
          <dd>{schedule.status === "ACTIVE" && next ? next : "Not scheduled while paused"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Last scheduled audit</dt>
          <dd>
            {lastRunText(schedule.last_run_status, schedule.last_run_reason)}
            {lastAt ? <span className="text-muted-foreground"> · {lastAt}</span> : null}
          </dd>
        </div>
      </dl>
      {schedule.consecutive_failures > 0 && schedule.status === "ACTIVE" && (
        <p className="text-xs text-muted-foreground">
          {schedule.consecutive_failures} scheduled audit{schedule.consecutive_failures === 1 ? "" : "s"} in a row couldn&apos;t
          finish. Recurring audits pause automatically if this keeps happening.
        </p>
      )}
      <p className="text-xs text-muted-foreground">{usageText(schedule.usage.estimated_runs_per_month, schedule.usage.uses_ai)}</p>
      <div className="flex flex-wrap gap-2">
        {schedule.last_audit_id && (
          <Button size="sm" variant="ghost" onClick={() => go({ audit: schedule.last_audit_id })}>
            Open last scheduled audit
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => setEditing(true)}>
          Edit
        </Button>
        {schedule.status === "ACTIVE" ? (
          <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => run("pause", "Recurring audits paused.")}>
            <Pause className="size-3.5" aria-hidden="true" /> Pause
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={mutation.isPending || !schedule.schedules_enabled}
            onClick={() => run("resume", "Recurring audits resumed.")}
          >
            <Play className="size-3.5" aria-hidden="true" /> Resume
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={mutation.isPending} onClick={() => setConfirmCancel(true)}>
          Turn off
        </Button>
      </div>
      {feedback && (
        <p role="status" className="text-xs text-emerald-800 dark:text-success">
          {feedback}
        </p>
      )}
      {mutation.isError && (
        <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-3">
          <p className="text-sm text-destructive">{scheduleErrorMessage(mutation.error)}</p>
          {mutation.error instanceof ApiError && mutation.error.code === "ACCOUNT_DISCONNECTED" && (
            <Button size="sm" variant="outline" className="mt-2" onClick={onReconnect}>
              Reconnect Google
            </Button>
          )}
          {mutation.error instanceof ApiError && mutation.error.code === "LOCATION_CONTENT_EXPIRED" && (
            <Button size="sm" variant="outline" className="mt-2" disabled={refreshing} onClick={onRefreshLocations}>
              {refreshing ? "Refreshing…" : "Refresh locations"}
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setConfirmCancel(false);
        }}
        title="Turn off recurring audits?"
        description="No more audits will be scheduled for this location. An audit that is already running finishes; one that hasn't started yet is not run. Your audit history and actions are kept as usual."
        destructive
        confirmLabel={mutation.isPending ? "Turning off…" : "Turn off"}
        loading={mutation.isPending}
        onConfirm={() => run("cancel", "Recurring audits turned off.")}
      />
    </div>
  );
}
