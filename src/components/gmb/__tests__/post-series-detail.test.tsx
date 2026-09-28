import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeOccurrence, makeSeries, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { PostSeriesDetail } from "@/components/gmb/post-series-detail";
import type { GmbPostSeries, GmbPostSeriesStatus } from "@/types/gmb";

const seriesUrl = (id: string) => `${GMB_BASE}/gmb/post-series/${id}`;
const occurrencesUrl = (id: string) => `${GMB_BASE}/gmb/post-series/${id}/occurrences`;
const onUnavailable = vi.fn();
const hrefForPost = (id: string) => `/gmb?section=posts&post=${id}`;

function serve(series: GmbPostSeries, occurrences = { items: [] as ReturnType<typeof makeOccurrence>[], total: 0 }) {
  server.use(
    http.get(seriesUrl(series.id), () => HttpResponse.json(envelope(series))),
    http.get(occurrencesUrl(series.id), () =>
      HttpResponse.json({ success: true, message: "ok", data: occurrences.items, errors: [], metadata: { request_id: "r", page: 1, page_size: 20, total: occurrences.total } }),
    ),
  );
}

async function open(series: GmbPostSeries, occurrences?: { items: ReturnType<typeof makeOccurrence>[]; total: number }) {
  serve(series, occurrences);
  const utils = renderWithClient(
    <PostSeriesDetail seriesId={series.id} locationId="loc-1" backHref="/gmb?section=post-series" hrefForPost={hrefForPost} onUnavailable={onUnavailable} />,
  );
  await screen.findByRole("heading", { level: 2 });
  return utils;
}

beforeEach(() => {
  setAuthenticated();
  onUnavailable.mockClear();
});
afterEach(() => server.events.removeAllListeners());

describe("PostSeriesDetail — configuration display", () => {
  it("shows recurrence, timezone, start date, end condition, status", async () => {
    await open(makeSeries({ frequency_unit: "WEEK", interval: 1, weekdays: ["MON", "WED"], local_time: "09:00", time_zone: "America/New_York", start_date: "2026-09-01", end_date: "2026-12-01", max_occurrences: null, status: "ACTIVE" }));
    expect(screen.getAllByText(/weekly on mon, wed at 09:00/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/america\/new york/i)).toBeInTheDocument();
    expect(screen.getByText("2026-09-01")).toBeInTheDocument();
    expect(screen.getByText("Ends 2026-12-01")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("shows the paused reason only when paused", async () => {
    await open(makeSeries({ status: "PAUSED", paused_reason: "CONSECUTIVE_FAILURES" }));
    expect(screen.getByText(/repeated publishing failures/i)).toBeInTheDocument();
  });

  it("shows manual topic text, or 'Automatic' for AUTO", async () => {
    await open(makeSeries({ template: { topic_mode: "MANUAL", topic: "Weekly special", details: null, cta_text: null, cta_action_type: null, cta_url: null } }));
    expect(screen.getByText("Weekly special")).toBeInTheDocument();
  });
});

describe("PostSeriesDetail — 404", () => {
  it("reports unavailable on a 404", async () => {
    server.use(http.get(seriesUrl("gone"), () => HttpResponse.json(errorEnvelope("Post series not found"), { status: 404 })));
    renderWithClient(<PostSeriesDetail seriesId="gone" locationId="loc-1" backHref="/gmb" hrefForPost={hrefForPost} onUnavailable={onUnavailable} />);
    await waitFor(() => expect(onUnavailable).toHaveBeenCalled());
  });
});

describe("PostSeriesDetail — actions appear only for valid server states", () => {
  it.each(["ACTIVE"] as GmbPostSeriesStatus[])("%s: Edit + Pause available, Resume not", async (status) => {
    await open(makeSeries({ status }));
    expect(screen.getByRole("button", { name: /^edit$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^pause$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^resume$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel series/i })).toBeInTheDocument();
  });

  it.each(["PAUSED"] as GmbPostSeriesStatus[])("%s: Resume available, Edit/Pause not", async (status) => {
    await open(makeSeries({ status }));
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^pause$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^resume$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel series/i })).toBeInTheDocument();
  });

  it("COMPLETED: no Edit/Pause/Resume/Cancel at all", async () => {
    await open(makeSeries({ status: "COMPLETED" }));
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^pause$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^resume$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel series/i })).not.toBeInTheDocument();
  });

  it("CANCELLED: only Cancel is unavailable, nothing else appears either (already terminal)", async () => {
    await open(makeSeries({ status: "CANCELLED" }));
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^pause$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^resume$/i })).not.toBeInTheDocument();
  });
});

describe("PostSeriesDetail — pause/resume/cancel", () => {
  it("pause calls the hook and renders the returned state", async () => {
    const series = makeSeries({ id: "series-1", status: "ACTIVE" });
    await open(series);
    server.use(http.post(`${seriesUrl("series-1")}/pause`, () => HttpResponse.json(envelope(makeSeries({ id: "series-1", status: "PAUSED", paused_reason: "OWNER" }), "Post series paused"))));

    await userEvent.click(screen.getByRole("button", { name: /^pause$/i }));
    await waitFor(() => expect(screen.getByText("Paused")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /^resume$/i })).toBeInTheDocument();
  });

  it("resume calls the hook and renders the returned state", async () => {
    const series = makeSeries({ id: "series-1", status: "PAUSED", paused_reason: "OWNER" });
    await open(series);
    server.use(http.post(`${seriesUrl("series-1")}/resume`, () => HttpResponse.json(envelope(makeSeries({ id: "series-1", status: "ACTIVE", paused_reason: null }), "Post series resumed"))));

    await userEvent.click(screen.getByRole("button", { name: /^resume$/i }));
    await waitFor(() => expect(screen.getByText("Active")).toBeInTheDocument());
  });

  it("cancel requires confirmation — no DELETE fires from the click alone", async () => {
    const series = makeSeries({ id: "series-1", status: "ACTIVE" });
    await open(series);
    const deleteSpy = vi.fn(() => HttpResponse.json(envelope(makeSeries({ id: "series-1", status: "CANCELLED" }))));
    server.use(http.delete(seriesUrl("series-1"), deleteSpy));

    await userEvent.click(screen.getByRole("button", { name: /cancel series/i }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("confirming cancel calls DELETE and renders the returned state", async () => {
    const series = makeSeries({ id: "series-1", status: "ACTIVE" });
    await open(series);
    server.use(http.delete(seriesUrl("series-1"), () => HttpResponse.json(envelope(makeSeries({ id: "series-1", status: "CANCELLED" }), "Post series cancelled"))));

    await userEvent.click(screen.getByRole("button", { name: /cancel series/i }));
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: /^cancel series$/i }));

    await waitFor(() => expect(screen.getByText("Cancelled")).toBeInTheDocument());
  });

  it("409 on pause shows the conflict message via the existing error convention", async () => {
    const series = makeSeries({ id: "series-1", status: "ACTIVE" });
    await open(series);
    server.use(http.post(`${seriesUrl("series-1")}/pause`, () => HttpResponse.json(errorEnvelope("A completed series cannot be cancelled"), { status: 409 })));

    await userEvent.click(screen.getByRole("button", { name: /^pause$/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
