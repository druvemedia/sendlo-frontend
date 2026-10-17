import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  makeAccount,
  makeAutomation,
  makeLocation,
  makePost,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import type { GmbPost } from "@/types/gmb";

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
import { useGmbParams } from "@/components/gmb/use-gmb-params";

/**
 * POST-MGMT-1: the posts list views. The backend decides which posts each view holds (`?status=`) and
 * drops failed generation attempts; the UI only chooses the view, keeps it in the URL and renders the
 * per-view empty state.
 */
const BASE_SEARCH = "account=acc-1&section=posts&location=loc-1";
const requestedViews: (string | null)[] = [];

function serve(posts: GmbPost[] = [makePost()]) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      requestedViews.push(params.get("status"));
      return HttpResponse.json({
        success: true, message: "ok", data: posts, errors: [],
        metadata: { request_id: "r", page: Number(params.get("page")), page_size: 20, total: posts.length },
      });
    }),
    http.get(`${GMB_BASE}/gmb/locations/:id/context`, () => HttpResponse.json(envelope(null))),
    http.get(`${GMB_BASE}/gmb/locations/:id/automation`, () => HttpResponse.json(envelope(makeAutomation()))),
  );
}

beforeEach(() => {
  replace.mockClear();
  requestedViews.length = 0;
  search = BASE_SEARCH;
  window.localStorage.clear();
  window.sessionStorage.clear();
  setAuthenticated();
});

describe("Posts list views", () => {
  it("asks the server for the 'all' view by default and shows every view as a tab", async () => {
    serve();
    renderWithClient(<GmbWorkspace />);
    expect((await screen.findAllByText("Original title")).length).toBeGreaterThan(0);
    expect(requestedViews).toEqual(["all"]);
    for (const name of ["All", "Drafts", "Pending", "Published", "Needs attention", "Removed from Google", "Discarded"]) {
      expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
  });

  it("choosing a view puts it in the URL and drops the page number", async () => {
    search = `${BASE_SEARCH}&page=3`;
    serve();
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("tab", { name: "Published" }));
    const url = replace.mock.calls.at(-1)![0] as string;
    expect(url).toContain("postView=published");
    expect(url).not.toContain("page=");
  });

  it("?postView=published asks for published posts and shows when each was published", async () => {
    search = `${BASE_SEARCH}&postView=published`;
    serve([makePost({ workflow_status: "PUBLISHED", published_at: "2026-09-21T10:00:00Z" })]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/^Published /)).toBeInTheDocument();
    expect(requestedViews).toEqual(["published"]);
    expect(screen.getByRole("tab", { name: "Published" })).toHaveAttribute("aria-selected", "true");
  });

  it("an edited post the server returns in Published keeps its publication date and shows its real state", async () => {
    search = `${BASE_SEARCH}&postView=published`;
    serve([makePost({ workflow_status: "EDITED", published_at: "2026-09-21T10:00:00Z" })]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/^Published /)).toBeInTheDocument();
    expect(screen.getAllByText("Edited").length).toBeGreaterThan(0);
    expect(requestedViews).toEqual(["published"]);
  });

  it("an unknown ?postView= falls back to 'all'", async () => {
    search = `${BASE_SEARCH}&postView=everything`;
    serve();
    renderWithClient(<GmbWorkspace />);
    expect((await screen.findAllByText("Original title")).length).toBeGreaterThan(0);
    expect(requestedViews).toEqual(["all"]);
  });

  it.each([
    ["published", "No published posts yet"],
    ["drafts", "No drafts"],
    ["pending", "Nothing pending"],
    ["attention", "Nothing needs attention"],
    ["removed", "Nothing removed"],
    ["discarded", "Nothing discarded"],
    ["all", "No posts yet"],
  ])("an empty %s view has its own empty state", async (view, title) => {
    search = `${BASE_SEARCH}&postView=${view}`;
    serve([]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(title)).toBeInTheDocument();
  });
});

describe("useGmbParams — postView", () => {
  it("keeps the view across a location switch, drops it on a section change, and resets the page on a view change", () => {
    search = `${BASE_SEARCH}&postView=drafts&page=2`;
    const { result } = renderHook(() => useGmbParams());
    expect(result.current.postView).toBe("drafts");
    expect(result.current.buildHref({ location: "loc-2" })).toContain("postView=drafts");
    expect(result.current.buildHref({ section: "reviews" })).not.toContain("postView");
    const changed = result.current.buildHref({ postView: "published" });
    expect(changed).toContain("postView=published");
    expect(changed).not.toContain("page=");
    expect(result.current.buildHref({ postView: "all" })).not.toContain("postView");
  });
});

describe("refresh", () => {
  it("the server is asked again for the same view after a refetch (state survives in the URL)", async () => {
    search = `${BASE_SEARCH}&postView=published`;
    serve([makePost({ workflow_status: "PUBLISHED", published_at: "2026-09-21T10:00:00Z" })]);
    const { unmount } = renderWithClient(<GmbWorkspace />);
    await screen.findByText(/^Published /);
    unmount();
    renderWithClient(<GmbWorkspace />);
    await waitFor(() => expect(requestedViews.filter((v) => v === "published").length).toBe(2));
  });
});
