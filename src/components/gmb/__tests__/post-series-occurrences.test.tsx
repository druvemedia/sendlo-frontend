import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, errorEnvelope, makeOccurrence, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { PostSeriesOccurrences } from "@/components/gmb/post-series-occurrences";
import type { GmbPostSeriesOccurrence, GmbPostSeriesOccurrenceStatus } from "@/types/gmb";

const occurrencesUrl = `${GMB_BASE}/gmb/post-series/series-1/occurrences`;
const hrefForPost = (id: string) => `/gmb?section=posts&post=${id}`;

function paged(items: GmbPostSeriesOccurrence[], page: number, total: number) {
  return HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page, page_size: 20, total } });
}

beforeEach(() => setAuthenticated());
afterEach(() => server.events.removeAllListeners());

async function open(items: GmbPostSeriesOccurrence[], total = items.length) {
  server.use(http.get(occurrencesUrl, () => paged(items, 1, total)));
  const utils = renderWithClient(<PostSeriesOccurrences seriesId="series-1" hrefForPost={hrefForPost} />);
  await waitFor(() => expect(screen.queryByText(/loading occurrence history/i)).not.toBeInTheDocument());
  return utils;
}

describe("PostSeriesOccurrences — rendering", () => {
  it("renders an empty state when there are none", async () => {
    await open([]);
    expect(screen.getByText(/no occurrences yet/i)).toBeInTheDocument();
  });

  it("renders a row per occurrence with date and status", async () => {
    await open([makeOccurrence({ id: "occ-1", occurrence_date: "2026-10-05", status: "PUBLISHED" }), makeOccurrence({ id: "occ-2", occurrence_date: "2026-10-06", status: "SKIPPED" })]);
    expect(screen.getByText("2026-10-05")).toBeInTheDocument();
    expect(screen.getByText("2026-10-06")).toBeInTheDocument();
    expect(screen.getByText("Published")).toBeInTheDocument();
    expect(screen.getByText("Skipped")).toBeInTheDocument();
  });

  it.each([
    "PENDING_GENERATION", "GENERATING", "AWAITING_APPROVAL", "SCHEDULED", "PUBLISHING", "PUBLISHED",
    "FAILED", "UNKNOWN", "GENERATION_FAILED", "EXPIRED", "SKIPPED", "CANCELLED", "MISSED",
  ] as GmbPostSeriesOccurrenceStatus[])("renders the exact backend status %s without crashing", async (status) => {
    await open([makeOccurrence({ status })]);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("shows the failure_message verbatim when present", async () => {
    await open([makeOccurrence({ status: "FAILED", failure_message: "Google did not confirm the post as submitted" })]);
    expect(screen.getByText("Google did not confirm the post as submitted")).toBeInTheDocument();
  });
});

describe("PostSeriesOccurrences — GMB-11F pre-generation block", () => {
  it("renders an actionable explanation for NO_TOPIC_AVAILABLE, never the raw exception name", async () => {
    await open([
      makeOccurrence({
        status: "PENDING_GENERATION",
        failure_reason: "GENERATION_RETRY",
        failure_message: "Draft generation failed (ValidationException)", // an older backend's text
        generation_block_reason: "NO_TOPIC_AVAILABLE",
      }),
    ]);
    const message = screen.getByText(/generation blocked: no topic is available for this auto series/i);
    expect(message).toHaveTextContent(/set a manual topic/i);
    expect(message).toHaveTextContent(/add services in sendlo or sync services from your google business profile/i); // GMB-11G
    expect(message).toHaveClass("whitespace-normal"); // wraps inside the nowrap table cell on mobile
    expect(screen.queryByText(/validationexception/i)).not.toBeInTheDocument();
  });

  it("GMB-12G-4: renders plain language for TOPIC_UNRELATED, never the enum or the generic failure text", async () => {
    await open([
      makeOccurrence({
        status: "GENERATION_FAILED",
        failure_reason: "GENERATION_FAILED",
        failure_message: "Draft generation failed (GenerationBlockedError)",
        generation_block_reason: "TOPIC_UNRELATED",
      }),
    ]);
    const message = screen.getByText(/this series' topic doesn't appear to relate to this business/i);
    expect(message).toHaveTextContent(/edit the series/i);
    expect(screen.queryByText(/TOPIC_UNRELATED/)).not.toBeInTheDocument();
    expect(screen.queryByText(/GenerationBlockedError/)).not.toBeInTheDocument();
  });

  it("keeps an AI/provider failure's own message", async () => {
    await open([
      makeOccurrence({
        status: "GENERATION_FAILED",
        failure_reason: "GENERATION_FAILED",
        failure_message: "Draft generation failed (ExternalServiceException)",
        generation_block_reason: null,
      }),
    ]);
    expect(screen.getByText("Draft generation failed (ExternalServiceException)")).toBeInTheDocument();
  });

  it("falls back to failure_message for an unknown future code", async () => {
    await open([makeOccurrence({ generation_block_reason: "SOMETHING_NEW", failure_message: "Backend explanation" })]);
    expect(screen.getByText("Backend explanation")).toBeInTheDocument();
  });

  it("renders without crashing when the field is absent (older backend) or null", async () => {
    const legacy = makeOccurrence({ failure_message: null });
    delete (legacy as Partial<GmbPostSeriesOccurrence>).generation_block_reason;
    await open([legacy, makeOccurrence({ id: "occ-2", generation_block_reason: null })]);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText(/generation blocked/i)).not.toBeInTheDocument();
  });
});

describe("PostSeriesOccurrences — post_id click-through, never a per-row fetch", () => {
  it("a row with post_id links to the existing post detail route", async () => {
    await open([makeOccurrence({ post_id: "post-42" })]);
    const link = screen.getByRole("link", { name: /view post/i });
    expect(link).toHaveAttribute("href", "/gmb?section=posts&post=post-42");
  });

  it("a row with no post_id shows plain text, no link", async () => {
    await open([makeOccurrence({ post_id: null })]);
    expect(screen.queryByRole("link", { name: /view post/i })).not.toBeInTheDocument();
    expect(screen.getByText(/not yet generated/i)).toBeInTheDocument();
  });

  it("never issues a GET to /gmb/posts/* for any row (no N+1)", async () => {
    const seen: string[] = [];
    server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname}`));
    await open([makeOccurrence({ post_id: "post-1" }), makeOccurrence({ id: "occ-2", post_id: "post-2" }), makeOccurrence({ id: "occ-3", post_id: "post-3" })]);
    expect(seen.filter((s) => s.includes("/gmb/posts/"))).toEqual([]);
  });
});

describe("PostSeriesOccurrences — pagination", () => {
  it("no pagination controls when everything fits on one page", async () => {
    await open([makeOccurrence()], 1);
    expect(screen.queryByRole("navigation", { name: /occurrence history pagination/i })).not.toBeInTheDocument();
  });

  it("paginates using the backend contract, never fetching all pages at once", async () => {
    const seen: string[] = [];
    server.use(
      http.get(occurrencesUrl, ({ request }) => {
        seen.push(request.url);
        const page = Number(new URL(request.url).searchParams.get("page"));
        return paged([makeOccurrence({ id: `occ-${page}`, occurrence_date: `2026-10-0${page}` })], page, 45);
      }),
    );
    renderWithClient(<PostSeriesOccurrences seriesId="series-1" hrefForPost={hrefForPost} />);
    await screen.findByText("2026-10-01");
    expect(screen.getByText(/page 1 of 3/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    await screen.findByText("2026-10-02");
    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
    expect(seen.filter((u) => u.includes("page=3")).length).toBe(0); // never eagerly fetches every page
  });
});

describe("PostSeriesOccurrences — skip", () => {
  it("skip is offered only for still-open statuses", async () => {
    await open([makeOccurrence({ id: "occ-1", status: "AWAITING_APPROVAL" }), makeOccurrence({ id: "occ-2", status: "PUBLISHED" })]);
    const skipButtons = screen.getAllByRole("button", { name: /^skip$/i });
    expect(skipButtons).toHaveLength(1);
  });

  it("skip invalidates the occurrence query (a plain re-GET) rather than optimistically mutating the row", async () => {
    let getCount = 0;
    server.use(
      http.get(occurrencesUrl, () => {
        getCount++;
        return paged([makeOccurrence({ id: "occ-1", status: "AWAITING_APPROVAL" })], 1, 1);
      }),
      http.post(`${occurrencesUrl}/occ-1/skip`, () => HttpResponse.json({ success: true, message: "Occurrence skipped", data: { id: "occ-1", status: "SKIPPED" }, errors: [], metadata: null })),
    );
    renderWithClient(<PostSeriesOccurrences seriesId="series-1" hrefForPost={hrefForPost} />);
    await screen.findByRole("button", { name: /^skip$/i });
    expect(getCount).toBe(1);

    await userEvent.click(screen.getByRole("button", { name: /^skip$/i }));
    await waitFor(() => expect(getCount).toBe(2)); // re-fetched, never patched client-side
  });

  it("a 409 on skip surfaces via the existing error banner convention", async () => {
    await open([makeOccurrence({ id: "occ-1", status: "AWAITING_APPROVAL" })]);
    server.use(http.post(`${occurrencesUrl}/occ-1/skip`, () => HttpResponse.json(errorEnvelope("This occurrence has already been published"), { status: 409 })));

    await userEvent.click(screen.getByRole("button", { name: /^skip$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already been published/i);
  });
});
