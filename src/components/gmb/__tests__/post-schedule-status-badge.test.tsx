import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ScheduleStatusBadge } from "@/components/gmb/post-schedule-status-badge";
import { scheduleStatusLabel } from "@/lib/gmbSchedule";
import type { GmbPostScheduleStatus } from "@/types/gmb";

const ALL_STATUSES: GmbPostScheduleStatus[] = ["SCHEDULED", "PUBLISHING", "PUBLISHED", "FAILED", "UNKNOWN", "MISSED", "CANCELLED"];

describe("ScheduleStatusBadge", () => {
  it("renders nothing for null/undefined — no active schedule is not a state to badge", () => {
    const { container: a } = render(<ScheduleStatusBadge status={null} />);
    expect(a).toBeEmptyDOMElement();
    const { container: b } = render(<ScheduleStatusBadge status={undefined} />);
    expect(b).toBeEmptyDOMElement();
  });

  it.each(ALL_STATUSES)("renders the exact mapped label for every exact backend value: %s", (status) => {
    render(<ScheduleStatusBadge status={status} />);
    expect(screen.getByText(scheduleStatusLabel(status))).toBeInTheDocument();
  });

  it("PUBLISHED is visually distinct from FAILED", () => {
    const { container: ok } = render(<ScheduleStatusBadge status="PUBLISHED" />);
    const { container: fail } = render(<ScheduleStatusBadge status="FAILED" />);
    expect(ok.querySelector("[data-slot=badge]")?.className).not.toBe(fail.querySelector("[data-slot=badge]")?.className);
  });

  it("SCHEDULED is visually distinct from CANCELLED", () => {
    const { container: scheduled } = render(<ScheduleStatusBadge status="SCHEDULED" />);
    const { container: cancelled } = render(<ScheduleStatusBadge status="CANCELLED" />);
    expect(scheduled.querySelector("[data-slot=badge]")?.className).not.toBe(cancelled.querySelector("[data-slot=badge]")?.className);
  });

  it("an unrecognised value still renders its raw text rather than being dropped (contract-drift safety)", () => {
    render(<ScheduleStatusBadge status={"SOME_FUTURE_VALUE" as unknown as GmbPostScheduleStatus} />);
    expect(screen.getByText("SOME_FUTURE_VALUE")).toBeInTheDocument();
  });
});
