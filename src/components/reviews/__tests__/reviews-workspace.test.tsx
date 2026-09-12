import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/reviews",
  useSearchParams: () => new URLSearchParams(search),
}));

import { ReviewsWorkspace } from "@/components/reviews/reviews-workspace";

const biz = (over: Record<string, unknown> = {}) => ({
  id: "b1",
  name: "Acme Salon",
  description: null,
  niche: "salon",
  niche_id: null,
  is_active: true,
  created_at: "",
  updated_at: "",
  ...over,
});

beforeEach(() => {
  replace.mockClear();
  search = "";
  setAuthenticated();
  try {
    window.localStorage.clear();
  } catch {
    /* ignore */
  }
});

describe("ReviewsWorkspace (O-01)", () => {
  it("renders the 'create your first business' CTA when the owner has none", async () => {
    server.use(http.get(`${REVIEW_BASE}/review/businesses`, () => HttpResponse.json(envelope([]))));
    renderWithClient(<ReviewsWorkspace />);
    expect(await screen.findByText(/create your first business/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /create business/i })).toHaveAttribute(
      "href",
      "/reviews/businesses/new",
    );
  });

  it("renders the workspace shell (switcher + sections) when a business exists", async () => {
    search = "business=b1&section=overview";
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses`, () => HttpResponse.json(envelope([biz()]))),
      http.get(`${REVIEW_BASE}/review/analytics/overview`, () =>
        HttpResponse.json(
          envelope({
            date_from: "2026-01-01",
            date_to: "2026-01-07",
            campaigns_in_scope: 2,
            totals: { sessions_started: 40, reviews_collected: 12 },
            conversions: { rating_to_positive: { numerator: 30, denominator: 40, pct: 75 }, overall: { numerator: 8, denominator: 40, pct: 20 } },
            deltas_vs_previous_period: {},
          }),
        ),
      ),
    );
    renderWithClient(<ReviewsWorkspace />);

    // switcher shows the business name; the workspace tabs render
    expect(await screen.findByRole("button", { name: /acme salon/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /locations/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^context/i })).toBeInTheDocument();
    // overview tiles from the analytics call
    expect(await screen.findByText("40")).toBeInTheDocument();
  });

  it("switching a section calls the URL updater (onSectionChange → go)", async () => {
    search = "business=b1&section=overview";
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses`, () => HttpResponse.json(envelope([biz()]))),
      http.get(`${REVIEW_BASE}/review/analytics/overview`, () => HttpResponse.json(errorEnvelope("no data"), { status: 404 })),
    );
    renderWithClient(<ReviewsWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: /^context/i }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("section=context"), expect.anything()));
  });

  it("GAP-3: the Inbox tab renders the real owner inbox, not the old placeholder", async () => {
    search = "business=b1&section=inbox";
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses`, () => HttpResponse.json(envelope([biz()]))),
      http.get(`${REVIEW_BASE}/review/businesses/b1/locations`, () => HttpResponse.json(envelope([]))),
      http.get(`${REVIEW_BASE}/review/reviews`, () =>
        HttpResponse.json({
          success: true,
          message: "ok",
          data: [],
          errors: [],
          metadata: { request_id: "r", page: 1, page_size: 20, total: 0 },
        }),
      ),
    );
    renderWithClient(<ReviewsWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: /^inbox$/i }));
    expect(await screen.findByText(/no reviews yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/BACKEND GAP-3/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/doesn.t exist yet/i)).not.toBeInTheDocument();
  });

  it("surfaces a list load error with a retry", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses`, () =>
        HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL_ERROR", message: "boom" }]), { status: 500 }),
      ),
    );
    renderWithClient(<ReviewsWorkspace />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });
});
