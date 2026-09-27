import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, makeReview, renderWithClient, replyStatus, setAuthenticated } from "@/test/gmb-test-utils";
import { ReviewDetail } from "@/components/gmb/review-detail";
import type { GmbReview } from "@/types/gmb";

const seen: string[] = [];
const onUnavailable = vi.fn();

function serveReview(over: Partial<GmbReview> = {}) {
  server.use(
    http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview({ comment: "Lovely coffee", ...over })))),
    http.get(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(null)))),
  );
}

beforeEach(() => {
  seen.length = 0;
  onUnavailable.mockClear();
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("ReviewDetail — belongs to the selected location", () => {
  it("renders a review whose gmb_location_id matches, and loads its reply workflow", async () => {
    serveReview({ gmb_location_id: "loc-1" });
    renderWithClient(<ReviewDetail reviewId="rev-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    expect(await screen.findByText("Lovely coffee")).toBeInTheDocument();
    await waitFor(() => expect(seen).toContain("GET /reviews/rev-1/reply"));
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it("a review of ANOTHER location is never rendered, its reply workflow is never mounted, and it is reported as unavailable", async () => {
    serveReview({ gmb_location_id: "loc-2" });
    renderWithClient(<ReviewDetail reviewId="rev-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);

    expect(await screen.findByText("This review is no longer available.")).toBeInTheDocument();
    expect(screen.queryByText("Lovely coffee")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /generate ai reply/i })).not.toBeInTheDocument();
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(seen.filter((s) => s.includes("/reply"))).toEqual([]);
    expect(seen.filter((s) => !s.startsWith("GET"))).toEqual([]);
  });
});

describe("ReviewDetail — GMB-9G: reviewer photo + media", () => {
  it("shows the reviewer's photo and every attached media item, labelled as the customer review", async () => {
    serveReview({
      gmb_location_id: "loc-1",
      reviewer_profile_photo_url: "https://lh3.example/jane.jpg",
      reviewer_anonymous: false,
      media: [{ type: "IMAGE", thumbnail_url: "https://lh3.example/p1.jpg", video_url: null, label: "Storefront" }],
    });
    const { container } = renderWithClient(<ReviewDetail reviewId="rev-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    expect(await screen.findByText("Lovely coffee")).toBeInTheDocument();
    expect(screen.getByLabelText(/customer review/i)).toBeInTheDocument();
    expect(container.querySelector('img[src="https://lh3.example/jane.jpg"]')).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Storefront" })).toBeInTheDocument();
  });

  it("a review with no media renders no media gallery at all", async () => {
    serveReview({ gmb_location_id: "loc-1", media: [] });
    renderWithClient(<ReviewDetail reviewId="rev-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    await screen.findByText("Lovely coffee");
    expect(screen.queryByRole("group", { name: /review media/i })).not.toBeInTheDocument();
  });
});
