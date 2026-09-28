"use client";

import { useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ErrorBanner } from "@/components/shared/error-banner";
import { PostScheduleDialog } from "@/components/gmb/post-schedule-dialog";
import { ScheduleStatusBadge } from "@/components/gmb/post-schedule-status-badge";
import { useCancelSchedule } from "@/hooks/gmb/useGmbSchedule";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { canCreateSchedule, canModifySchedule, scheduleUnavailableReason } from "@/lib/gmbSchedule";
import { timezoneLabel } from "@/lib/gmbTimezone";
import type { GmbPost } from "@/types/gmb";

/**
 * GMB-10H-3: the post-detail scheduling section — create / display / reschedule / cancel a one-time
 * schedule, entirely inline (no route). Renders nothing at all for a non-Update post (OFFER/EVENT),
 * exactly mirroring `PostWorkflowActions`' own suppression of Publish for those types — there is no
 * redundant second "can't be scheduled" note alongside the existing one in `post-detail.tsx`.
 *
 * `post.schedule` is the single source of truth for "is there an active schedule" (the backend never
 * embeds a CANCELLED one — see `useGmbSchedule.ts`'s own header), so this never tracks its own "did we
 * just schedule/cancel" flag; it only reacts to what the post cache says right now.
 */
export function PostSchedule({ post }: { post: GmbPost }) {
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const cancel = useCancelSchedule(post.id);

  if (post.post_type !== "UPDATE") return null;

  const schedule = post.schedule;
  const modifiable = canModifySchedule(schedule);

  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <CalendarClock className="size-3.5" aria-hidden="true" />
          Schedule
        </span>
        {schedule && <ScheduleStatusBadge status={schedule.status} />}
      </div>

      {schedule ? (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
            <dt className="text-muted-foreground">Local time</dt>
            <dd>
              {schedule.scheduled_for_local.replace("T", " ")} ({timezoneLabel(schedule.time_zone)})
            </dd>
            <dt className="text-muted-foreground">UTC offset</dt>
            <dd>{schedule.utc_offset}</dd>
          </dl>
          {schedule.failure_message && <p className="text-xs text-destructive">{schedule.failure_message}</p>}

          {modifiable && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" size="xs" variant="outline" onClick={() => setRescheduleOpen(true)}>
                Reschedule
              </Button>
              <Button type="button" size="xs" variant="ghost" disabled={cancel.isPending} onClick={() => setConfirmCancelOpen(true)}>
                {cancel.isPending ? (
                  <>
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" /> Cancelling…
                  </>
                ) : (
                  "Cancel schedule"
                )}
              </Button>
            </div>
          )}
          {cancel.isError && <ErrorBanner message={gmbErrorMessage(cancel.error)} />}
        </>
      ) : canCreateSchedule(post) ? (
        <Button type="button" size="xs" variant="outline" onClick={() => setScheduleOpen(true)}>
          Schedule for later
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">{scheduleUnavailableReason(post)}</p>
      )}

      <PostScheduleDialog
        postId={post.id}
        locationId={post.gmb_location_id}
        mode="create"
        schedule={null}
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
      />
      <PostScheduleDialog
        postId={post.id}
        locationId={post.gmb_location_id}
        mode="reschedule"
        schedule={schedule}
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
      />

      <ConfirmDialog
        open={confirmCancelOpen}
        onOpenChange={(open) => {
          if (!open && !cancel.isPending) setConfirmCancelOpen(false);
        }}
        title="Cancel this schedule?"
        description="This post will no longer publish automatically. You can schedule it again afterwards."
        destructive
        confirmLabel={cancel.isPending ? "Cancelling…" : "Cancel schedule"}
        loading={cancel.isPending}
        onConfirm={() => {
          cancel.mutate(undefined, { onSettled: () => setConfirmCancelOpen(false) });
        }}
      />
    </div>
  );
}
