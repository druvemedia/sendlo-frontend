import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

const replace = vi.fn();
let search = "business=b1";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/reviews/analytics",
  useSearchParams: () => new URLSearchParams(search),
}));

import { AnalyticsView } from "@/components/reviews/analytics-view";

beforeEach(() => {
  setAuthenticated();
  replace.mockClear();
  search = "business=b1";
});

const A = `${REVIEW_BASE}/review/analytics`;

function mockBusiness() {
  server.use(
    http.get(`${REVIEW_BASE}/review/businesses/b1`, () =>
      HttpResponse.json(envelope({ id: "b1", name: "Acme", is_active: true })),
    ),
  );
}
const overview = {
  date_from: "2026-01-01",
  date_to: "2026-01-07",
  campaigns_in_scope: 2,
  totals: { sessions_started: 40, reviews_copied: 7, questionnaire_completed: 24, reviews_collected: 12 },
  conversions: {
    rating_to_positive: { numerator: 30, denominator: 34, pct: 88.2 },
    questionnaire_completed_to_collected: { numerator: 12, denominator: 24, pct: 50 },
    overall: { numerator: 5, denominator: 40, pct: 12.5 },
  },
  deltas_vs_previous_period: { sessions_started: 25, reviews_copied: -10 },
};

describe("AnalyticsView (O-10 / RC-6)", () => {
  it("no business param → CTA back to Reviews", () => {
    search = "";
    renderWithClient(<AnalyticsView />);
    expect(screen.getByRole("link", { name: /go to reviews/i })).toHaveAttribute("href", "/reviews");
  });

  it("renders the filter bar + Overview tab tiles with deltas (text sign, not colour-only)", async () => {
    mockBusiness();
    server.use(http.get(`${A}/overview`, () => HttpResponse.json(envelope(overview))));
    renderWithClient(<AnalyticsView />);

    expect(await screen.findByText("Analytics — Acme")).toBeInTheDocument();
    expect(screen.getByLabelText(/period/i)).toBeInTheDocument();
    expect(await screen.findByText(/sessions started/i)).toBeInTheDocument();
    expect(screen.getByText(/▲ 25.0% vs previous/)).toBeInTheDocument();
    expect(screen.getByText(/▼ 10.0% vs previous/)).toBeInTheDocument();
  });

  it("a custom range > 366 days is blocked with the API message and fires no request", async () => {
    mockBusiness();
    let calls = 0;
    server.use(
      http.get(`${A}/overview`, () => {
        calls += 1;
        return HttpResponse.json(envelope(overview));
      }),
    );
    search = "business=b1&period=custom&from=2025-01-01&to=2026-06-01";
    renderWithClient(<AnalyticsView />);

    expect(await screen.findByText("Date range must be 366 days or fewer")).toBeInTheDocument();
    // the guarded query is never fired
    await new Promise((r) => setTimeout(r, 60));
    expect(calls).toBe(0);
  });

  it("only the active tab fetches — Overview render never calls /funnel", async () => {
    mockBusiness();
    let overviewCalls = 0;
    let funnelCalls = 0;
    server.use(
      http.get(`${A}/overview`, () => {
        overviewCalls += 1;
        return HttpResponse.json(envelope(overview));
      }),
      http.get(`${A}/funnel`, () => {
        funnelCalls += 1;
        return HttpResponse.json(envelope({ date_from: "", date_to: "", stages: [], overall_conversion_pct: null }));
      }),
    );
    renderWithClient(<AnalyticsView />);
    await screen.findByText(/sessions started/i);
    await new Promise((r) => setTimeout(r, 40));
    expect(overviewCalls).toBe(1);
    expect(funnelCalls).toBe(0);
  });

  it("Funnel tab renders funnel data and the overall conversion", async () => {
    mockBusiness();
    let funnelCalls = 0;
    search = "business=b1&tab=funnel";
    server.use(
      http.get(`${A}/overview`, () => HttpResponse.json(envelope(overview))),
      http.get(`${A}/funnel`, () => {
        funnelCalls += 1;
        return HttpResponse.json(
          envelope({
            date_from: "2026-01-01",
            date_to: "2026-01-07",
            stages: [
              { key: "sessions_started", label: "Sessions started", count: 40, step_conversion_pct: null },
              { key: "google_redirected", label: "Continued to Google", count: 5, step_conversion_pct: 12.5 },
            ],
            overall_conversion_pct: 12.5,
          }),
        );
      }),
    );
    renderWithClient(<AnalyticsView />);
    expect(await screen.findByText(/overall session → google conversion/i)).toBeInTheDocument();
    expect(funnelCalls).toBe(1);
  });

  it("Trends tab: metric select + a data-table alternative to the chart", async () => {
    mockBusiness();
    search = "business=b1&tab=trends";
    server.use(
      http.get(`${A}/timeseries`, ({ request }) => {
        const metric = new URL(request.url).searchParams.get("metric");
        return HttpResponse.json(
          envelope({
            metric,
            granularity: "day",
            date_from: "2026-01-01",
            date_to: "2026-01-02",
            points: [
              { date: "2026-01-01", value: 4 },
              { date: "2026-01-02", value: 7 },
            ],
          }),
        );
      }),
    );
    renderWithClient(<AnalyticsView />);

    expect(await screen.findByLabelText(/metric/i)).toBeInTheDocument();
    // data table is the default (text alternative), chart is opt-in
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Jan 1, 2026")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /show chart/i }));
    expect(screen.getByRole("img", { name: /per day/i })).toBeInTheDocument();
  });

  it("Campaigns tab renders a sortable table", async () => {
    mockBusiness();
    search = "business=b1&tab=campaigns";
    server.use(
      http.get(`${A}/campaigns`, () =>
        HttpResponse.json(
          envelope({
            date_from: "2026-01-01",
            date_to: "2026-01-07",
            campaigns: [
              {
                campaign_id: "c1",
                campaign_name: "Front desk",
                campaign_type: "RECEPTION",
                is_active: true,
                sessions_started: 5,
                questionnaire_completed: 3,
                reviews_collected: 2,
                reviews_generated: 2,
                reviews_copied: 1,
                google_redirects: 1,
                redirect_conversion_pct: 50,
              },
              {
                campaign_id: "c2",
                campaign_name: "Billing",
                campaign_type: "BILLING",
                is_active: false,
                sessions_started: 20,
                questionnaire_completed: 10,
                reviews_collected: 6,
                reviews_generated: 5,
                reviews_copied: 4,
                google_redirects: 3,
                redirect_conversion_pct: 75,
              },
            ],
          }),
        ),
      ),
    );
    renderWithClient(<AnalyticsView />);
    const table = await screen.findByRole("table");
    await within(table).findByText("Billing");
    // default sort: sessions desc → Billing (20) before Front desk (5)
    let rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Billing")).toBeInTheDocument();
    // clicking a new column sorts it descending → "Front desk" before "Billing" by name
    await userEvent.click(within(table).getByRole("button", { name: /campaign/i }));
    rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Front desk")).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: /campaign/i })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
  });
});
