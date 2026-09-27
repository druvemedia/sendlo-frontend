import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  expectOnlyLocationIdsStored,
  expectOnlyLocationKeysWritten,
  makeAccount,
  makeAutomation,
  makeLocation,
  makeReply,
  makeReplySummary,
  makeReview,
  renderWithClient,
  replyStatus,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import type { GmbLocation, GmbReview } from "@/types/gmb";

let search = "";
const replace = vi.fn((url: string) => {
  search = new URL(url, "http://x").search.slice(1);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const BASE_SEARCH = "account=acc-1&section=reviews&location=loc-1";
const seen: string[] = [];
const count = (prefix: string) => seen.filter((s) => s.startsWith(prefix)).length;

function pageResponse(items: GmbReview[], p: number, total: number) {
  return HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page: p, page_size: 20, total } });
}

function serve(over: { location?: GmbLocation; reviews?: GmbReview[]; total?: number } = {}) {
  const reviews = over.reviews ?? [makeReview()];
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([over.location ?? makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/reviews`, ({ request }) =>
      pageResponse(reviews, Number(new URL(request.url).searchParams.get("page")), over.total ?? reviews.length),
    ),
    http.get(`${GMB_BASE}/gmb/locations/:id/context`, () => HttpResponse.json(envelope(null))),
    http.get(`${GMB_BASE}/gmb/locations/:id/automation`, () => HttpResponse.json(envelope(makeAutomation()))),
  );
}

beforeEach(() => {
  replace.mockClear();
  seen.length = 0;
  search = BASE_SEARCH;
  window.localStorage.clear();
  window.sessionStorage.clear();
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("Reviews section — navigation", () => {
  it("Reviews is a real workspace tab; choosing it updates ?section=reviews", async () => {
    search = "account=acc-1";
    serve();
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Reviews" }));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("section=reviews"), { scroll: false });
  });

  it("with no ?location=, opens the active location's reviews directly — no picker — and canonicalises the URL", async () => {
    search = "account=acc-1&section=reviews";
    serve();
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Great service!")).toBeInTheDocument();
    expect(screen.queryByText(/choose a location/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /all locations/i })).not.toBeInTheDocument();
    expect(count("GET /locations/loc-1/reviews")).toBe(1);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("location=loc-1"), { scroll: false }));
  });

  it("the location detail links to that location's reviews", async () => {
    search = "account=acc-1&section=locations&location=loc-1";
    serve();
    renderWithClient(<GmbWorkspace />);
    const link = await screen.findByRole("link", { name: /view reviews/i });
    expect(link.getAttribute("href")).toContain("section=reviews");
    expect(link.getAttribute("href")).toContain("location=loc-1");
  });

  it("a disconnected account shows the reconnect state, not reviews", async () => {
    server.use(http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount({ connected: false })]))));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("This Google account is disconnected")).toBeInTheDocument();
  });

  it("an unknown ?location= is never trusted: the default location's reviews open, the URL is corrected, and the user is told", async () => {
    search = "account=acc-1&section=reviews&location=nope";
    serve();
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Great service!")).toBeInTheDocument();
    expect(await screen.findByText(/isn't on this google account/i)).toBeInTheDocument();
    expect(seen.some((s) => s.includes("/locations/nope"))).toBe(false); // the stranger's id is never requested
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("location=loc-1"), { scroll: false }));
  });
});

describe("Review list", () => {
  it("shows a loading state, then the rows", async () => {
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/reviews`, async () => {
        await delay(100);
        return pageResponse([makeReview()], 1, 1);
      }),
    );
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/loading reviews/i)).toBeInTheDocument();
    expect(await screen.findByText("Jane D.")).toBeInTheDocument();
  });

  it("renders reviewer, star rating (as text too), comment; anonymous reviewers are not named; Google-replied rows are marked", async () => {
    serve({
      reviews: [
        makeReview({ id: "a", reviewer_display_name: "Jane D.", star_rating: 4, comment: "Lovely place" }),
        makeReview({ id: "b", reviewer_anonymous: true, reviewer_display_name: "Secret Name", star_rating: null, comment: null, google_reply_comment: "Thanks!" }),
      ],
    });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Jane D.")).toBeInTheDocument();
    expect(screen.getByText("4 out of 5 stars")).toBeInTheDocument();
    expect(screen.getByText("Lovely place")).toBeInTheDocument();
    expect(screen.getByText("Anonymous reviewer")).toBeInTheDocument();
    expect(screen.queryByText("Secret Name")).not.toBeInTheDocument();
    expect(screen.getByText("No star rating")).toBeInTheDocument();
    expect(screen.getByText("No written comment.")).toBeInTheDocument();
    expect(screen.getAllByText("Replied on Google")).toHaveLength(1);
  });

  it("GMB-9G: shows the reviewer's profile photo and an attachment count badge for reviews with media", async () => {
    serve({
      reviews: [
        makeReview({
          id: "a",
          reviewer_display_name: "Jane D.",
          reviewer_profile_photo_url: "https://lh3.example/jane.jpg",
          media: [
            { type: "IMAGE", thumbnail_url: "https://lh3.example/p1.jpg", video_url: null, label: null },
            { type: "IMAGE", thumbnail_url: "https://lh3.example/p2.jpg", video_url: null, label: null },
          ],
        }),
        makeReview({ id: "b", reviewer_display_name: "Bob", media: [] }),
      ],
    });
    const { container } = renderWithClient(<GmbWorkspace />);
    await screen.findByText("Jane D.");
    expect(container.querySelector('img[src="https://lh3.example/jane.jpg"]')).toBeInTheDocument();
    expect(screen.getByText("2 attachments")).toBeInTheDocument();
  });

  it("rows link to ?review=<id>, and the list never fetches any reply state", async () => {
    serve({ reviews: [makeReview({ id: "a" }), makeReview({ id: "b", reviewer_display_name: "Bob" })] });
    renderWithClient(<GmbWorkspace />);
    const links = await screen.findAllByRole("link", { name: /jane d\.|bob/i });
    expect(links.map((l) => l.getAttribute("href")).join(" ")).toContain("review=a");
    await new Promise((r) => setTimeout(r, 100));
    expect(seen.filter((s) => s.includes("/reply"))).toEqual([]);
  });

  describe("GMB-9H/9I: review.reply — list-level workflow state", () => {
    it("a review with no reply attempt shows no workflow badge", async () => {
      serve({ reviews: [makeReview({ id: "a", reply: null })] });
      renderWithClient(<GmbWorkspace />);
      await screen.findByText("Jane D.");
      expect(screen.queryByText(/ai draft|edited|approved|published|conflicts with google|publish failed/i)).not.toBeInTheDocument();
    });

    it.each([
      ["GENERATED", "AI draft"],
      ["EDITED", "Edited"],
      ["APPROVED", "Approved"],
      ["PUBLISHED", "Published"],
      ["PUBLISH_FAILED", "Publish failed"],
      ["CONFLICT", "Conflicts with Google"],
    ] as const)("workflow_status %s renders as %s, straight from the list response", async (status, label) => {
      serve({ reviews: [makeReview({ id: "a", reply: makeReplySummary({ workflow_status: status }) })] });
      renderWithClient(<GmbWorkspace />);
      await screen.findByText("Jane D.");
      expect(await screen.findByText(label)).toBeInTheDocument();
      await new Promise((r) => setTimeout(r, 100));
      expect(seen.filter((s) => s.includes("/reply"))).toEqual([]); // still zero per-row requests
    });

    it("origin OWNER shows 'Manual', origin AUTOMATION shows 'Automated'", async () => {
      serve({
        reviews: [
          makeReview({ id: "a", reply: makeReplySummary({ origin: "OWNER" }) }),
          makeReview({ id: "b", reviewer_display_name: "Bob", reply: makeReplySummary({ origin: "AUTOMATION" }) }),
        ],
      });
      renderWithClient(<GmbWorkspace />);
      await screen.findByText("Jane D.");
      expect(screen.getByText("Manual")).toBeInTheDocument();
      expect(screen.getByText("Automated")).toBeInTheDocument();
    });

    it("a held automation attempt (non-null hold_reason on a still-GENERATED/APPROVED row) is flagged 'Needs attention'", async () => {
      serve({ reviews: [makeReview({ id: "a", reply: makeReplySummary({ origin: "AUTOMATION", workflow_status: "APPROVED", hold_reason: "CONSENT_REVOKED" }) })] });
      renderWithClient(<GmbWorkspace />);
      await screen.findByText("Jane D.");
      expect(await screen.findByText("Needs attention")).toBeInTheDocument();
    });

    it("a PUBLISHED row (hold_reason always null there) is never flagged 'Needs attention'", async () => {
      serve({ reviews: [makeReview({ id: "a", reply: makeReplySummary({ workflow_status: "PUBLISHED", hold_reason: null }) })] });
      renderWithClient(<GmbWorkspace />);
      await screen.findByText("Jane D.");
      expect(screen.queryByText("Needs attention")).not.toBeInTheDocument();
    });

    it("list and detail agree on workflow_status for the same review (no second, competing definition)", async () => {
      search = `${BASE_SEARCH}&review=rev-1`;
      serve({ reviews: [makeReview({ id: "rev-1", reply: makeReplySummary({ workflow_status: "APPROVED", origin: "OWNER" }) })] });
      server.use(
        http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview({ id: "rev-1", reply: makeReplySummary({ workflow_status: "APPROVED", origin: "OWNER" }) })))),
        http.get(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "APPROVED", origin: "OWNER" }))))),
      );
      renderWithClient(<GmbWorkspace />);
      expect(await screen.findByText(/approved — ready to publish/i)).toBeInTheDocument();
      expect(screen.getByText("Approved", { exact: true })).toBeInTheDocument(); // the detail panel's own badge
    });
  });

  it("empty → 'No reviews yet'", async () => {
    serve({ reviews: [], total: 0 });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No reviews yet")).toBeInTheDocument();
  });

  it("an error shows a manual retry and is not retried automatically", async () => {
    serve();
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/reviews`, () => {
        calls++;
        return calls === 1 ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 }) : pageResponse([makeReview()], 1, 1);
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const alert = await screen.findByRole("alert");
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Jane D.")).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it("paginates from metadata.total (no has_next): page 1 of 3, Next → ?page=2, Previous disabled", async () => {
    serve({ total: 45 });
    renderWithClient(<GmbWorkspace />);
    const nav = await screen.findByRole("navigation", { name: /reviews pagination/i });
    expect(nav).toHaveTextContent("Page 1 of 3 · 45 reviews");
    expect(within(nav).getByRole("link", { name: /next/i }).getAttribute("href")).toContain("page=2");
    expect(within(nav).queryByRole("link", { name: /previous/i })).not.toBeInTheDocument();
  });

  it("page 2 requests page=2&page_size=20 and offers Previous (back to page 1) and Next", async () => {
    search = `${BASE_SEARCH}&page=2`;
    serve({ total: 45 });
    renderWithClient(<GmbWorkspace />);
    const nav = await screen.findByRole("navigation", { name: /reviews pagination/i });
    expect(nav).toHaveTextContent("Page 2 of 3");
    expect(within(nav).getByRole("link", { name: /previous/i }).getAttribute("href")).not.toContain("page=");
    expect(within(nav).getByRole("link", { name: /next/i }).getAttribute("href")).toContain("page=3");
    expect(seen).toContain("GET /locations/loc-1/reviews");
  });

  it("the last page has no Next link", async () => {
    search = `${BASE_SEARCH}&page=3`;
    serve({ total: 45 });
    renderWithClient(<GmbWorkspace />);
    const nav = await screen.findByRole("navigation", { name: /reviews pagination/i });
    expect(within(nav).queryByRole("link", { name: /next/i })).not.toBeInTheDocument();
  });

  it("a page beyond the end shows an empty page with a way back to page 1", async () => {
    search = `${BASE_SEARCH}&page=9`;
    serve({ reviews: [], total: 3 });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No reviews on this page")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /first page/i })).toBeInTheDocument();
  });
});

describe("Review sync — queue, then explicit check", () => {
  it("shows the location's review sync status", async () => {
    serve({ location: makeLocation({ enabled: true, review_sync_status: "PARTIAL", last_review_sync_at: "2026-09-19T10:00:00+00:00", last_review_sync_error: "Some reviews could not be fetched" }) });
    renderWithClient(<GmbWorkspace />);
    const block = await screen.findByRole("region", { name: /review sync/i });
    expect(block).toHaveTextContent("Partially synced");
    expect(block).toHaveTextContent("Some reviews could not be fetched");
  });

  it("Sync reviews: disabled while queuing, one POST, then 'Sync queued' — never claims the reviews are updated, and re-reads nothing", async () => {
    serve();
    let posts = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, async () => {
        posts++;
        await delay(100);
        return HttpResponse.json(envelope(null));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Jane D.");
    const listGets = count("GET /locations/loc-1/reviews");
    const discovery = count("GET /accounts/acc-1/locations");

    await userEvent.click(screen.getByRole("button", { name: "Sync reviews" }));
    const busy = await screen.findByRole("button", { name: /queuing/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);

    const msg = await screen.findByText(/sync queued/i);
    expect(msg).toHaveTextContent(/aren.t updated yet/i);
    expect(screen.queryByText(/reviews (are|have been) (now )?(updated|synced)|sync (complete|finished|done)/i)).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300)); // no timer-driven work
    expect(posts).toBe(1);
    expect(count("GET /locations/loc-1/reviews")).toBe(listGets);
    expect(count("GET /accounts/acc-1/locations")).toBe(discovery);
  });

  it("a failed queue (429) shows rate-limit copy and is not resent", async () => {
    serve();
    let posts = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => {
        posts++;
        return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Sync reviews" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 250));
    expect(posts).toBe(1);
    expect(screen.queryByText(/sync queued/i)).not.toBeInTheDocument();
  });

  it("GMB-I1-PHASE-3: an ineligible location (409 CONFLICT) is refused safely — never shows 'Sync queued', never awaits, not auto-retried", async () => {
    serve();
    let posts = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => {
        posts++;
        return HttpResponse.json(errorEnvelope("This location can't be synced right now", [{ code: "CONFLICT", message: "x" }]), { status: 409 });
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Jane D.");
    const listGets = count("GET /locations/loc-1/reviews");

    await userEvent.click(await screen.findByRole("button", { name: "Sync reviews" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/can.t be synced right now/i);
    expect(screen.queryByText(/sync queued/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/still syncing/i)).not.toBeInTheDocument();

    await new Promise((r) => setTimeout(r, 250)); // no timer-driven retry
    expect(posts).toBe(1);
    expect(count("GET /locations/loc-1/reviews")).toBe(listGets); // never invalidated
    expect(screen.getByRole("button", { name: "Sync reviews" })).toBeEnabled(); // ready to try again, not stuck
  });

  it("Check sync status while PENDING → 'Still syncing', list NOT refetched", async () => {
    serve({ location: makeLocation({ enabled: true, review_sync_status: "PENDING" }) });
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => HttpResponse.json(envelope(null))));
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Jane D.");
    const listGets = count("GET /locations/loc-1/reviews");
    await userEvent.click(screen.getByRole("button", { name: "Sync reviews" }));
    await screen.findByText(/sync queued/i);

    await userEvent.click(screen.getByRole("button", { name: /check sync status/i }));
    expect(await screen.findByText(/still syncing/i)).toBeInTheDocument();
    expect(count("GET /accounts/acc-1/locations")).toBe(2); // first load + this one explicit check
    expect(count("GET /locations/loc-1/reviews")).toBe(listGets);
  });

  it("Check sync status once the sync has finished → status updates and the reviews list is refetched", async () => {
    let status: GmbLocation["review_sync_status"] = "PENDING";
    let reviews = [makeReview()];
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true, review_sync_status: status })]))),
      http.get(`${GMB_BASE}/gmb/locations/loc-1/reviews`, () => pageResponse(reviews, 1, reviews.length)),
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => HttpResponse.json(envelope(null))),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Jane D.");
    await userEvent.click(screen.getByRole("button", { name: "Sync reviews" }));
    await screen.findByText(/sync queued/i);

    status = "OK";
    reviews = [makeReview(), makeReview({ id: "rev-new", reviewer_display_name: "Newly Synced" })];
    await userEvent.click(screen.getByRole("button", { name: /check sync status/i }));

    expect(await screen.findByText("Newly Synced")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /review sync/i })).toHaveTextContent("Up to date");
    expect(count("GET /accounts/acc-1/locations")).toBe(2);
  });

  it("Check sync status is disabled while checking and a rate-limited check shows friendly copy without auto-resend", async () => {
    let discovery = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, async () => {
        discovery++;
        if (discovery === 1) return HttpResponse.json(envelope([makeLocation({ enabled: true })]));
        await delay(80);
        return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
      http.get(`${GMB_BASE}/gmb/locations/loc-1/reviews`, () => pageResponse([makeReview()], 1, 1)),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Jane D.");
    await userEvent.click(screen.getByRole("button", { name: /check sync status/i }));
    expect(await screen.findByRole("button", { name: /checking/i })).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 200));
    expect(discovery).toBe(2);
  });
});

describe("Review detail", () => {
  it("opens one review: its text, Google's current reply, and loads its reply workflow lazily (exactly once)", async () => {
    search = `${BASE_SEARCH}&review=rev-1`;
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () =>
        HttpResponse.json(envelope(makeReview({ comment: "Great service!", google_reply_comment: "Thanks from Google side", google_reply_state: "SOMETHING_NEW", google_review_reply_url: "https://g.example/reply" }))),
      ),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(makeReply())))),
    );
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("Great service!")).toBeInTheDocument();
    const google = screen.getByRole("region", { name: /reply currently on google/i });
    expect(google).toHaveTextContent("Thanks from Google side");
    expect(google).toHaveTextContent("SOMETHING_NEW"); // open enum: shown raw, never dropped
    expect(within(google).getByRole("link", { name: /view on google/i })).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(await screen.findByRole("heading", { name: /your reply/i })).toBeInTheDocument();
    expect(count("GET /reviews/rev-1/reply")).toBe(1);
    expect(count("GET /locations/loc-1/reviews")).toBe(0); // no list fetch while a review is open
  });

  it("does not link a non-https Google reply URL", async () => {
    search = `${BASE_SEARCH}&review=rev-1`;
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview({ google_reply_comment: "x", google_review_reply_url: "javascript:alert(1)" })))),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(null)))),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByRole("region", { name: /reply currently on google/i });
    expect(screen.queryByRole("link", { name: /view on google/i })).not.toBeInTheDocument();
  });

  it("an expired review (404): 'no longer available', closes the detail, returns to a refetched list, no error banner, nothing stored", async () => {
    search = `${BASE_SEARCH}&review=rev-gone`;
    serve({ reviews: [makeReview({ id: "rev-still-here", reviewer_display_name: "Still Here" })] });
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-gone`, () =>
        HttpResponse.json(errorEnvelope("Review not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
      ),
    );
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    renderWithClient(<GmbWorkspace />);

    // detail closed → back on the list, with the notice
    expect(await screen.findByText("Still Here")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("This review is no longer available.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(); // not a generic retryable error
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
    const lastUrl = replace.mock.calls.at(-1)?.[0] as string;
    expect(lastUrl).not.toContain("review=");
    expect(lastUrl).toContain("location=loc-1");
    expect(seen.filter((s) => s.includes("/reply"))).toEqual([]); // never even asked for the reply of a gone review
    expectOnlyLocationIdsStored(["rev-gone", "rev-still-here"]); // the location id may be remembered; no review id ever is
    expectOnlyLocationKeysWritten(setItem.mock.calls);

    await userEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(screen.queryByText("This review is no longer available.")).not.toBeInTheDocument();
    setItem.mockRestore();
  });

  it("a non-404 error on the review shows a retryable error (not the 'unavailable' message)", async () => {
    search = `${BASE_SEARCH}&review=rev-1`;
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })),
    );
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText(/no longer available/i)).not.toBeInTheDocument();
  });

  it("the review id is never written to browser storage while browsing and replying", async () => {
    search = `${BASE_SEARCH}&review=rev-1`;
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(null)))),
      http.post(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(makeReply())))),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Generate AI reply" }));
    await screen.findByRole("button", { name: "Approve reply" });
    expectOnlyLocationIdsStored(["rev-1", "reply"]);
  });

  it("the back link returns to the review list (review param cleared)", async () => {
    search = `${BASE_SEARCH}&review=rev-1&page=2`;
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1/reply`, () => HttpResponse.json(envelope(replyStatus(null)))),
    );
    renderWithClient(<GmbWorkspace />);
    const back = await screen.findByRole("link", { name: /all reviews/i });
    expect(back.getAttribute("href")).not.toContain("review=");
    expect(back.getAttribute("href")).toContain("page=2");
  });
});
