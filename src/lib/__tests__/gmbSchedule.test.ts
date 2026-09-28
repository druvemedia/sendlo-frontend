import { describe, expect, it } from "vitest";
import {
  advisoryScheduleHint,
  buildRescheduleInput,
  buildScheduleInput,
  canCreateSchedule,
  canModifySchedule,
  scheduleStatusLabel,
  scheduleToFormValues,
  scheduleUnavailableReason,
} from "@/lib/gmbSchedule";
import { makePost, makeSchedule } from "@/test/gmb-test-utils";
import type { GmbPostScheduleStatus } from "@/types/gmb";

describe("canCreateSchedule", () => {
  it("true only for an APPROVED Update post with no active schedule", () => {
    expect(canCreateSchedule(makePost({ post_type: "UPDATE", workflow_status: "APPROVED", schedule: null }))).toBe(true);
  });

  it("false for a non-Update post, even if APPROVED", () => {
    expect(canCreateSchedule(makePost({ post_type: "OFFER", workflow_status: "APPROVED", schedule: null }))).toBe(false);
    expect(canCreateSchedule(makePost({ post_type: "EVENT", workflow_status: "APPROVED", schedule: null }))).toBe(false);
  });

  it("false for every non-APPROVED workflow status, including PUBLISH_FAILED (the backend requires exactly APPROVED)", () => {
    for (const status of ["GENERATED", "EDITED", "PUBLISHED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN"] as const) {
      expect(canCreateSchedule(makePost({ post_type: "UPDATE", workflow_status: status, schedule: null }))).toBe(false);
    }
  });

  it("false when a schedule already exists, even if otherwise eligible", () => {
    expect(canCreateSchedule(makePost({ post_type: "UPDATE", workflow_status: "APPROVED", schedule: makeSchedule() }))).toBe(false);
  });
});

describe("canModifySchedule", () => {
  it("true only for status SCHEDULED", () => {
    expect(canModifySchedule(makeSchedule({ status: "SCHEDULED" }))).toBe(true);
  });

  it.each(["PUBLISHING", "PUBLISHED", "FAILED", "UNKNOWN", "MISSED", "CANCELLED"] as GmbPostScheduleStatus[])(
    "false for %s",
    (status) => {
      expect(canModifySchedule(makeSchedule({ status }))).toBe(false);
    },
  );

  it("false for null (no schedule)", () => {
    expect(canModifySchedule(null)).toBe(false);
  });
});

describe("scheduleUnavailableReason", () => {
  it("null (nothing to explain) when eligible", () => {
    expect(scheduleUnavailableReason(makePost({ post_type: "UPDATE", workflow_status: "APPROVED" }))).toBeNull();
  });

  it("explains a non-Update post", () => {
    expect(scheduleUnavailableReason(makePost({ post_type: "OFFER", workflow_status: "APPROVED" }))).toMatch(/only update posts/i);
  });

  it("explains a not-yet-approved Update post without inventing backend reasoning", () => {
    expect(scheduleUnavailableReason(makePost({ post_type: "UPDATE", workflow_status: "GENERATED" }))).toMatch(/approve/i);
  });
});

describe("buildScheduleInput / buildRescheduleInput — exact backend contract fields only", () => {
  it("create: only scheduled_for_local and time_zone, joined with a literal T, no reformatting", () => {
    const input = buildScheduleInput({ date: "2026-10-05", time: "14:30", time_zone: "Asia/Kolkata" });
    expect(input).toEqual({ scheduled_for_local: "2026-10-05T14:30", time_zone: "Asia/Kolkata" });
    expect(Object.keys(input).sort()).toEqual(["scheduled_for_local", "time_zone"]);
  });

  it("reschedule: the create fields plus exactly the given version, nothing else", () => {
    const input = buildRescheduleInput({ date: "2026-10-05", time: "14:30", time_zone: "Asia/Kolkata" }, 3);
    expect(input).toEqual({ scheduled_for_local: "2026-10-05T14:30", time_zone: "Asia/Kolkata", version: 3 });
    expect(Object.keys(input).sort()).toEqual(["scheduled_for_local", "time_zone", "version"]);
  });
});

describe("scheduleToFormValues", () => {
  it("reschedule mode: pre-fills from the schedule's own local snapshot, never scheduled_for/utc_offset", () => {
    const schedule = makeSchedule({ scheduled_for_local: "2026-09-21T09:00", time_zone: "Asia/Kolkata" });
    expect(scheduleToFormValues(schedule, null)).toEqual({ date: "2026-09-21", time: "09:00", time_zone: "Asia/Kolkata" });
  });

  it("create mode: empty date/time, timezone defaults to the given business-context zone", () => {
    expect(scheduleToFormValues(null, "America/New_York")).toEqual({ date: "", time: "", time_zone: "America/New_York" });
  });

  it("create mode with no context timezone: empty timezone too — never inferred from anywhere else", () => {
    expect(scheduleToFormValues(null, null)).toEqual({ date: "", time: "", time_zone: "" });
  });
});

describe("advisoryScheduleHint — advisory only, never authoritative", () => {
  it("null when date or time is missing", () => {
    expect(advisoryScheduleHint("", "10:00")).toBeNull();
    expect(advisoryScheduleHint("2026-10-05", "")).toBeNull();
  });

  it("flags an obviously-past date as a soft hint", () => {
    expect(advisoryScheduleHint("2020-01-01", "09:00")).toMatch(/less than 5 minutes/i);
  });

  it("flags something far beyond 30 days as a soft hint", () => {
    const farFuture = new Date(Date.now() + 365 * 24 * 60 * 60_000);
    const date = farFuture.toISOString().slice(0, 10);
    expect(advisoryScheduleHint(date, "09:00")).toMatch(/more than 30 days/i);
  });

  it("no hint for a comfortably-in-range time", () => {
    const soon = new Date(Date.now() + 10 * 24 * 60 * 60_000);
    const date = soon.toISOString().slice(0, 10);
    expect(advisoryScheduleHint(date, "12:00")).toBeNull();
  });
});

describe("scheduleStatusLabel — the exact backend union, no fallthrough bugs", () => {
  it.each(["SCHEDULED", "PUBLISHING", "PUBLISHED", "FAILED", "UNKNOWN", "MISSED", "CANCELLED"] as GmbPostScheduleStatus[])(
    "%s has a real, non-raw label",
    (status) => {
      const label = scheduleStatusLabel(status);
      expect(label).not.toBe(status);
      expect(label.length).toBeGreaterThan(0);
    },
  );

  it("null/undefined reads as 'not scheduled', never throws", () => {
    expect(scheduleStatusLabel(null)).toMatch(/not scheduled/i);
    expect(scheduleStatusLabel(undefined)).toMatch(/not scheduled/i);
  });

  it("an unrecognised value still renders its raw text rather than being dropped", () => {
    expect(scheduleStatusLabel("SOME_FUTURE_VALUE")).toBe("SOME_FUTURE_VALUE");
  });
});
