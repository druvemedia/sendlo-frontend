import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { OccurrenceStatusBadge, SeriesPausedReasonBadge, SeriesStatusBadge } from "@/components/gmb/post-series-status-badge";
import { occurrenceStatusLabel, pausedReasonLabel, seriesStatusLabel } from "@/lib/gmbPostSeries";
import type { GmbPostSeriesOccurrenceStatus, GmbPostSeriesPausedReason, GmbPostSeriesStatus } from "@/types/gmb";

const ALL_SERIES_STATUSES: GmbPostSeriesStatus[] = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"];
const ALL_PAUSED_REASONS: GmbPostSeriesPausedReason[] = [
  "OWNER",
  "LOCATION_CONTENT_EXPIRED",
  "LOCATION_DISABLED",
  "ACCOUNT_DISCONNECTED",
  "CONSECUTIVE_FAILURES",
  "NO_APPROVALS",
];
const ALL_OCCURRENCE_STATUSES: GmbPostSeriesOccurrenceStatus[] = [
  "PENDING_GENERATION",
  "GENERATING",
  "AWAITING_APPROVAL",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
  "UNKNOWN",
  "GENERATION_FAILED",
  "EXPIRED",
  "SKIPPED",
  "CANCELLED",
  "MISSED",
];

describe("SeriesStatusBadge", () => {
  it("renders nothing for null/undefined", () => {
    const { container } = render(<SeriesStatusBadge status={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(ALL_SERIES_STATUSES)("renders the exact mapped label for %s", (status) => {
    render(<SeriesStatusBadge status={status} />);
    expect(screen.getByText(seriesStatusLabel(status))).toBeInTheDocument();
  });

  it("ACTIVE is visually distinct from CANCELLED", () => {
    const { container: active } = render(<SeriesStatusBadge status="ACTIVE" />);
    const { container: cancelled } = render(<SeriesStatusBadge status="CANCELLED" />);
    expect(active.querySelector("[data-slot=badge]")?.className).not.toBe(cancelled.querySelector("[data-slot=badge]")?.className);
  });
});

describe("SeriesPausedReasonBadge", () => {
  it("renders nothing when there is no reason (not paused, or backend gave none)", () => {
    const { container } = render(<SeriesPausedReasonBadge reason={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(ALL_PAUSED_REASONS)("renders the exact mapped label for %s, never the raw enum", (reason) => {
    render(<SeriesPausedReasonBadge reason={reason} />);
    expect(screen.getByText(pausedReasonLabel(reason)!)).toBeInTheDocument();
    expect(screen.queryByText(reason)).not.toBeInTheDocument();
  });
});

describe("OccurrenceStatusBadge", () => {
  it("renders nothing for null/undefined", () => {
    const { container } = render(<OccurrenceStatusBadge status={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(ALL_OCCURRENCE_STATUSES)("renders the exact mapped label for %s", (status) => {
    render(<OccurrenceStatusBadge status={status} />);
    expect(screen.getByText(occurrenceStatusLabel(status))).toBeInTheDocument();
  });

  it("PUBLISHED is visually distinct from FAILED", () => {
    const { container: ok } = render(<OccurrenceStatusBadge status="PUBLISHED" />);
    const { container: fail } = render(<OccurrenceStatusBadge status="FAILED" />);
    expect(ok.querySelector("[data-slot=badge]")?.className).not.toBe(fail.querySelector("[data-slot=badge]")?.className);
  });

  it("an unrecognised value still renders its raw text rather than being dropped", () => {
    render(<OccurrenceStatusBadge status={"SOME_FUTURE_VALUE" as unknown as GmbPostSeriesOccurrenceStatus} />);
    expect(screen.getByText("SOME_FUTURE_VALUE")).toBeInTheDocument();
  });
});

describe("the three status maps are independent (a collision like CANCELLED never bleeds a label across maps)", () => {
  it("SeriesStatusBadge CANCELLED and OccurrenceStatusBadge CANCELLED render their own independent labels", () => {
    const { container: series } = render(<SeriesStatusBadge status="CANCELLED" />);
    const { container: occurrence } = render(<OccurrenceStatusBadge status="CANCELLED" />);
    expect(series.textContent).toBe(seriesStatusLabel("CANCELLED"));
    expect(occurrence.textContent).toBe(occurrenceStatusLabel("CANCELLED"));
  });
});
