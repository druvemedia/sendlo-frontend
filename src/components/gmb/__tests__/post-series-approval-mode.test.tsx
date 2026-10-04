import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeContext,
  makePostAutomation,
  makePostConsent,
  makeSeries,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { PostSeriesFormDialog } from "@/components/gmb/post-series-form";
import { PostSeriesDetail } from "@/components/gmb/post-series-detail";
import { qk } from "@/lib/queryKeys";
import type { GmbPostAutomation, GmbPostSeries } from "@/types/gmb";

// GMB-12H-2: per-series approval mode (MANUAL / AUTO).

const CREATE_URL = `${GMB_BASE}/gmb/locations/loc-1/post-series`;
const POST_AUTO_URL = `${GMB_BASE}/gmb/locations/loc-1/automation/posts`;
const seriesUrl = (id: string) => `${GMB_BASE}/gmb/post-series/${id}`;
const withConsent = makePostAutomation({ post_mode: "AUTO_SERIES", effective_post_mode: "AUTO_SERIES", post_automation_consent: makePostConsent() });
const CONSENT_409 = "Grant post automation consent for this location before turning on automatic approval for a series";

function servePostAutomation(state: GmbPostAutomation) {
  server.use(http.get(POST_AUTO_URL, () => HttpResponse.json(envelope(state))));
}

beforeEach(() => {
  setAuthenticated();
  server.use(
    http.get(`${GMB_BASE}/gmb/locations/loc-1/context`, () => HttpResponse.json(envelope(makeContext({ time_zone: "UTC" })))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/services`, () =>
      HttpResponse.json(envelope({ items: [], eligible_for_auto_count: 1, owner_services_count: 0, owner_services_limit: 100 })),
    ),
  );
});
afterEach(() => server.events.removeAllListeners());

function renderForm(mode: "create" | "edit", series: GmbPostSeries | null = null, onSaved = vi.fn()) {
  const utils = renderWithClient(
    <PostSeriesFormDialog locationId="loc-1" mode={mode} series={series} open onOpenChange={vi.fn()} onSaved={onSaved} />,
  );
  return { ...utils, onSaved };
}
// Base UI marks a disabled checkbox with aria-disabled (no native `disabled` on the visible control).
const autoBox = () => screen.getByRole("checkbox", { name: /approve posts in this series automatically/i });

describe("series form — approval mode", () => {
  it("defaults to MANUAL and a MANUAL create sends no approval_mode at all", async () => {
    servePostAutomation(withConsent);
    let body: Record<string, unknown> = {};
    server.use(http.post(CREATE_URL, async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(envelope(makeSeries({ id: "s-new" })));
    }));
    const { onSaved } = renderForm("create");
    await waitFor(() => expect(autoBox()).not.toHaveAttribute("aria-disabled"));
    expect(autoBox()).not.toBeChecked();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: "2026-11-01" } });
    await userEvent.click(screen.getByRole("button", { name: /^create series$/i }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect("approval_mode" in body).toBe(false);
  });

  it("AUTO is disabled with an explanation when the backend reports no active consent", async () => {
    servePostAutomation(makePostAutomation());
    renderForm("create");
    expect(await screen.findByText(/automatic approval isn't available for this location/i)).toBeInTheDocument();
    expect(autoBox()).toHaveAttribute("aria-disabled", "true");
  });

  it("AUTO is disabled when the consent exists but acknowledges an outdated text", async () => {
    servePostAutomation(makePostAutomation({ post_automation_consent: makePostConsent({ consent_text_version: "old" }) }));
    renderForm("create");
    await screen.findByText(/automatic approval isn't available/i);
    expect(autoBox()).toHaveAttribute("aria-disabled", "true");
  });

  it("choosing AUTO shows the warning (scheduled-time wording) and a create sends approval_mode AUTO", async () => {
    servePostAutomation(withConsent);
    let body: Record<string, unknown> = {};
    server.use(http.post(CREATE_URL, async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(envelope(makeSeries({ id: "s-new", approval_mode: "AUTO" })));
    }));
    const { onSaved } = renderForm("create");
    await waitFor(() => expect(autoBox()).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(autoBox());
    const warning = screen.getByText(/automatic approval will allow future recurring posts in this series to publish without your manual approval/i);
    expect(warning).toHaveTextContent(/at their scheduled times/i);
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: "2026-11-01" } });
    await userEvent.click(screen.getByRole("button", { name: /^create series$/i }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ approval_mode: "AUTO" })));
    expect(body.approval_mode).toBe("AUTO");
  });

  it("edit MANUAL -> AUTO sends only version + approval_mode and reflects the server's series", async () => {
    servePostAutomation(withConsent);
    let body: unknown;
    const updated = makeSeries({ id: "series-1", version: 3, approval_mode: "AUTO" });
    server.use(http.put(seriesUrl("series-1"), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(updated));
    }));
    const { onSaved, client } = renderForm("edit", makeSeries({ id: "series-1", version: 2 }));
    client.setQueryData(qk.gmbPosts("loc-1", 1, 20), { seeded: true });
    await waitFor(() => expect(autoBox()).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(autoBox());
    await userEvent.click(screen.getByRole("button", { name: /^save changes$/i }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(body).toEqual({ version: 2, approval_mode: "AUTO" });
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20))?.isInvalidated).toBe(true); // posts re-read
  });

  it("an AUTO series can always be switched back to MANUAL, even without consent, with the withdrawal note", async () => {
    servePostAutomation(makePostAutomation());
    let body: unknown;
    server.use(http.put(seriesUrl("series-1"), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(makeSeries({ id: "series-1", version: 5, approval_mode: "MANUAL" })));
    }));
    renderForm("edit", makeSeries({ id: "series-1", version: 4, approval_mode: "AUTO" }));
    await screen.findByText(/approve posts in this series automatically/i);
    expect(autoBox()).toBeChecked();
    expect(autoBox()).not.toHaveAttribute("aria-disabled");
    await userEvent.click(autoBox());
    expect(screen.getByText(/haven't been published yet to your review/i)).toBeInTheDocument();
    expect(autoBox()).toHaveAttribute("aria-disabled", "true"); // and can't be turned back on without consent
    await userEvent.click(screen.getByRole("button", { name: /^save changes$/i }));
    await waitFor(() => expect(body).toEqual({ version: 4, approval_mode: "MANUAL" }));
  });

  it("a consent 409 shows fixed copy — not the 'series changed' conflict — and never pretends AUTO was saved", async () => {
    servePostAutomation(withConsent);
    const putSpy = vi.fn(async () => HttpResponse.json(errorEnvelope(CONSENT_409, [{ code: "CONFLICT", message: CONSENT_409 }]), { status: 409 }));
    server.use(
      http.put(seriesUrl("series-1"), putSpy),
      http.get(seriesUrl("series-1"), () => HttpResponse.json(envelope(makeSeries({ id: "series-1", version: 2 })))),
    );
    const { onSaved } = renderForm("edit", makeSeries({ id: "series-1", version: 2 }));
    await waitFor(() => expect(autoBox()).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(autoBox());
    await userEvent.click(screen.getByRole("button", { name: /^save changes$/i }));
    expect(await screen.findByText(/automatic approval needs active consent for this location/i)).toBeInTheDocument();
    expect(screen.queryByText(/series changed/i)).not.toBeInTheDocument();
    expect(screen.queryByText(CONSENT_409)).not.toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
    expect(putSpy).toHaveBeenCalledTimes(1);
  });
});

describe("series detail — approval mode", () => {
  async function openDetail(series: GmbPostSeries) {
    server.use(
      http.get(seriesUrl(series.id), () => HttpResponse.json(envelope(series))),
      http.get(`${seriesUrl(series.id)}/occurrences`, () =>
        HttpResponse.json({ success: true, message: "ok", data: [], errors: [], metadata: { request_id: "r", page: 1, page_size: 20, total: 0 } }),
      ),
    );
    renderWithClient(
      <PostSeriesDetail seriesId={series.id} locationId="loc-1" backHref="/gmb" hrefForPost={(id) => id} onUnavailable={vi.fn()} />,
    );
    await screen.findByRole("heading", { level: 2 });
  }

  it.each([
    ["AUTO", /automatic \(posts that pass the automatic checks are approved for you\)/i],
    ["MANUAL", /you approve every post/i],
    [undefined, /you approve every post/i], // an older backend without the field
  ] as const)("shows approval_mode %s", async (mode, label) => {
    await openDetail(makeSeries({ approval_mode: mode }));
    const row = screen.getByText("Approval").closest("div")!;
    expect(within(row).getByText(label)).toBeInTheDocument();
  });
});
