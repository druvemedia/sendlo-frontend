import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

let search = "";
const replace = vi.fn((url: string) => {
  search = url.includes("?") ? url.slice(url.indexOf("?") + 1) : "";
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/reviews",
  useSearchParams: () => new URLSearchParams(search),
}));

import { ReviewInboxPanel } from "@/components/reviews/review-inbox-panel";

function pagedEnvelope<T>(data: T[], page: number, page_size: number, total: number) {
  return { success: true, message: "ok", data, errors: [], metadata: { request_id: "r", page, page_size, total } };
}

const reviewItem = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  session_id: "s1",
  campaign_id: "c1",
  location_id: "l1",
  rating: 5,
  submission_status: "REVIEW_COLLECTED",
  generation_status: "SUCCEEDED",
  generated_text: "Fantastic service, would come again!",
  edited_text: null,
  services_selected: [{ service_id: "sv1", slug: "haircut", name: "Haircut", question_set_version_id: "v1" }],
  google_redirect: { copied: true, copied_at: "2026-01-01T00:00:00Z", redirected: true, redirected_at: "2026-01-01T00:01:00Z" },
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});

const feedbackItem = (over: Record<string, unknown> = {}) => ({
  id: "f1",
  session_id: "s2",
  campaign_id: "c1",
  location_id: "l1",
  rating: 2,
  submission_status: "PRIVATE_FEEDBACK_SUBMITTED",
  feedback_text: "The wait was too long.",
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});

beforeEach(() => {
  search = "business=b1";
  replace.mockClear();
  setAuthenticated();
  server.use(http.get(`${REVIEW_BASE}/review/businesses/b1/locations`, () => HttpResponse.json(envelope([]))));
});

describe("ReviewInboxPanel (GAP-3)", () => {
  it("loading → success: renders a review with rating, text, campaign/location and handoff status", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, () => HttpResponse.json(pagedEnvelope([reviewItem()], 1, 20, 1))),
    );
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    expect(await screen.findByText(/fantastic service/i)).toBeInTheDocument();
    expect(screen.getByText(/5 out of 5 stars/i)).toBeInTheDocument();
    expect(screen.getByText(/sent to google/i)).toBeInTheDocument();
    expect(screen.getByText(/haircut/i)).toBeInTheDocument();
  });

  it("empty state when there are no reviews", async () => {
    server.use(http.get(`${REVIEW_BASE}/review/reviews`, () => HttpResponse.json(pagedEnvelope([], 1, 20, 0))));
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    expect(await screen.findByText(/no reviews yet/i)).toBeInTheDocument();
  });

  it("error state with retry", async () => {
    let calls = 0;
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, () => {
        calls += 1;
        if (calls === 1) return HttpResponse.json(errorEnvelope("boom"), { status: 500 });
        return HttpResponse.json(pagedEnvelope([reviewItem()], 1, 20, 1));
      }),
    );
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText(/fantastic service/i)).toBeInTheDocument();
  });

  // The mocked `next/navigation` router here (matching `reviews-workspace.test.tsx`'s
  // own convention) records what URL a navigation WOULD go to, but doesn't drive a
  // re-render the way the real app router does — so URL-driven behavior is tested
  // two ways: (1) clicking calls `replace` with the right query string, and (2)
  // rendering with that query string already in place produces the right fetch/UI.

  it("clicking the Private Feedback tab navigates to inboxTab=feedback", async () => {
    server.use(http.get(`${REVIEW_BASE}/review/reviews`, () => HttpResponse.json(pagedEnvelope([reviewItem()], 1, 20, 1))));
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    await screen.findByText(/fantastic service/i);
    await userEvent.click(screen.getByRole("tab", { name: /private feedback/i }));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("inboxTab=feedback"), expect.anything());
  });

  it("with inboxTab=feedback in the URL, fetches /review/feedback (not /review/reviews) and shows its rating domain", async () => {
    search = "business=b1&inboxTab=feedback";
    let reviewsCalls = 0;
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, () => {
        reviewsCalls += 1;
        return HttpResponse.json(pagedEnvelope([reviewItem()], 1, 20, 1));
      }),
      http.get(`${REVIEW_BASE}/review/feedback`, () => HttpResponse.json(pagedEnvelope([feedbackItem()], 1, 20, 1))),
    );
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    expect(await screen.findByText(/wait was too long/i)).toBeInTheDocument();
    expect(screen.getByText(/2 out of 5 stars/i)).toBeInTheDocument();
    expect(reviewsCalls).toBe(0);

    const feedbackOptionValues = [...(screen.getByLabelText(/^rating$/i) as HTMLSelectElement).options].map(
      (o) => o.textContent,
    );
    expect(feedbackOptionValues).toEqual(expect.arrayContaining(["3 stars", "2 stars", "1 star"]));
    expect(feedbackOptionValues).not.toEqual(expect.arrayContaining(["5 stars"]));
  });

  it("the Reviews tab's rating filter offers only 4-5 stars", async () => {
    server.use(http.get(`${REVIEW_BASE}/review/reviews`, () => HttpResponse.json(pagedEnvelope([reviewItem()], 1, 20, 1))));
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    await screen.findByText(/fantastic service/i);
    const reviewOptionValues = [...(screen.getByLabelText(/^rating$/i) as HTMLSelectElement).options].map(
      (o) => o.textContent,
    );
    expect(reviewOptionValues).toEqual(expect.arrayContaining(["5 stars", "4 stars"]));
    expect(reviewOptionValues).not.toEqual(expect.arrayContaining(["1 star"]));
  });

  it("pagination: Previous is disabled on page 1; clicking Next navigates to page=2", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, () => HttpResponse.json(pagedEnvelope([reviewItem()], 1, 1, 2))),
    );
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    await screen.findByText(/fantastic service/i);
    expect(screen.getByRole("button", { name: /previous/i })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("page=2"), expect.anything());
  });

  it("pagination: with page=2 in the URL, requests page 2 from the server", async () => {
    search = "business=b1&page=2";
    const seen: number[] = [];
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, ({ request }) => {
        seen.push(Number(new URL(request.url).searchParams.get("page")));
        return HttpResponse.json(pagedEnvelope([reviewItem({ id: "r-2" })], 2, 1, 2));
      }),
    );
    renderWithClient(<ReviewInboxPanel businessId="b1" />);
    await screen.findByText(/fantastic service/i);
    expect(seen).toEqual([2]);
  });

  it("switching business (a new businessId prop) never shows the previous business's rows while loading", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, ({ request }) => {
        const bid = new URL(request.url).searchParams.get("business_id");
        return HttpResponse.json(pagedEnvelope([reviewItem({ id: `r-${bid}`, generated_text: `Text for ${bid}` })], 1, 20, 1));
      }),
      http.get(`${REVIEW_BASE}/review/businesses/b2/locations`, () => HttpResponse.json(envelope([]))),
    );
    const { rerender } = renderWithClient(<ReviewInboxPanel businessId="b1" />);
    await screen.findByText(/text for b1/i);

    rerender(<ReviewInboxPanel businessId="b2" />);
    // Old business's row must disappear (loading, not stale content) before the new one appears.
    await waitFor(() => expect(screen.queryByText(/text for b1/i)).not.toBeInTheDocument());
    await screen.findByText(/text for b2/i);
  });
});
