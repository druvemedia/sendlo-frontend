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

const BASE_SEARCH = "account=acc-1&section=posts&location=loc-1";
const seen: string[] = [];
const count = (prefix: string) => seen.filter((s) => s.startsWith(prefix)).length;

const pageResponse = (items: GmbPost[], p: number, total: number) =>
  HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page: p, page_size: 20, total } });

function serve(over: { posts?: GmbPost[]; total?: number } = {}) {
  const posts = over.posts ?? [makePost()];
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, ({ request }) =>
      pageResponse(posts, Number(new URL(request.url).searchParams.get("page")), over.total ?? posts.length),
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

describe("Posts section — navigation", () => {
  it("Posts is a real workspace tab; choosing it sets ?section=posts", async () => {
    search = "account=acc-1";
    serve();
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Posts" }));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("section=posts"), { scroll: false });
  });

  it("with no ?location=, opens the active location's posts directly — no picker — and canonicalises the URL", async () => {
    search = "account=acc-1&section=posts";
    serve();
    renderWithClient(<GmbWorkspace />);
    expect((await screen.findAllByText("Original title")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/choose a location/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /all locations/i })).not.toBeInTheDocument();
    expect(count("GET /locations/loc-1/posts")).toBe(1);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("location=loc-1"), { scroll: false }));
  });

  it("a disconnected account shows the reconnect state", async () => {
    server.use(http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount({ connected: false })]))));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("This Google account is disconnected")).toBeInTheDocument();
  });

  it("an unknown ?location= is never trusted: the default location's posts open, the URL is corrected, and the user is told", async () => {
    search = "account=acc-1&section=posts&location=nope";
    serve();
    renderWithClient(<GmbWorkspace />);
    expect((await screen.findAllByText("Original title")).length).toBeGreaterThan(0);
    expect(await screen.findByText(/isn't on this google account/i)).toBeInTheDocument();
    expect(seen.some((s) => s.includes("/locations/nope"))).toBe(false);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("location=loc-1"), { scroll: false }));
  });
});

describe("Post list", () => {
  it("loading, then rows built from the LIST response alone: type, Sendlo workflow status, and Google's side shown separately", async () => {
    serve({
      posts: [
        makePost({ id: "a", title: "Autumn menu", workflow_status: "APPROVED", edited_cta_action_type: "ORDER", edited_cta_url: "https://x.example" }),
        makePost({ id: "b", title: "Weekend sale", post_type: "OFFER", workflow_status: "GENERATED" }),
        makePost({ id: "c", title: "Live one", workflow_status: "PUBLISHED", published_at: "2026-09-15T10:00:00+00:00" }),
        makePost({ id: "d", title: "Unsure one", workflow_status: "PUBLISH_UNKNOWN" }),
      ],
    });
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, async () => {
        await delay(80);
        return pageResponse(
          [
            makePost({ id: "a", title: "Autumn menu", workflow_status: "APPROVED", edited_cta_action_type: "ORDER", edited_cta_url: "https://x.example" }),
            makePost({ id: "b", title: "Weekend sale", post_type: "OFFER", workflow_status: "GENERATED" }),
            makePost({ id: "c", title: "Live one", workflow_status: "PUBLISHED", published_at: "2026-09-15T10:00:00+00:00" }),
            makePost({ id: "d", title: "Unsure one", workflow_status: "PUBLISH_UNKNOWN" }),
          ],
          1,
          4,
        );
      }),
    );
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/loading posts/i)).toBeInTheDocument();
    expect(await screen.findByText("Autumn menu")).toBeInTheDocument();

    const row = (t: string) => screen.getByText(t).closest("li")!;
    expect(within(row("Autumn menu")).getByText("Approved")).toBeInTheDocument();
    expect(within(row("Autumn menu")).getByText("Update")).toBeInTheDocument();
    expect(within(row("Autumn menu")).getByText(/button: order/i)).toBeInTheDocument();
    expect(within(row("Weekend sale")).getByText("Offer")).toBeInTheDocument();
    expect(within(row("Weekend sale")).getByText(/can.t be published from sendlo yet/i)).toBeInTheDocument();
    expect(within(row("Live one")).getByText(/on google: published on google/i)).toBeInTheDocument();
    expect(within(row("Unsure one")).getByText("Publish outcome unknown")).toBeInTheDocument();
    expect(within(row("Unsure one")).getByText(/on google: google outcome not confirmed/i)).toBeInTheDocument();
  });

  it("NO N+1: opening the list makes one list request and ZERO per-post requests", async () => {
    serve({ posts: [makePost({ id: "a" }), makePost({ id: "b" }), makePost({ id: "c" }), makePost({ id: "d" })] });
    renderWithClient(<GmbWorkspace />);
    await screen.findAllByRole("link", { name: /original title/i });
    await new Promise((r) => setTimeout(r, 150));
    expect(count("GET /locations/loc-1/posts")).toBe(1);
    expect(seen.filter((s) => /^GET \/posts\//.test(s))).toEqual([]);
  });

  it("rows link to ?post=<id>", async () => {
    serve({ posts: [makePost({ id: "a", title: "First" })] });
    renderWithClient(<GmbWorkspace />);
    const link = await screen.findByRole("link", { name: /first/i });
    expect(link.getAttribute("href")).toContain("post=a");
  });

  it("empty → 'No posts yet'", async () => {
    serve({ posts: [], total: 0 });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No posts yet")).toBeInTheDocument();
  });

  it("an error offers a manual retry and is not retried automatically", async () => {
    serve();
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, () => {
        calls++;
        return calls === 1 ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 }) : pageResponse([makePost()], 1, 1);
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const alert = await screen.findByRole("alert");
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("link", { name: /original title/i })).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it("paginates from metadata.total (no has_next)", async () => {
    serve({ total: 45 });
    renderWithClient(<GmbWorkspace />);
    const nav = await screen.findByRole("navigation", { name: /posts pagination/i });
    expect(nav).toHaveTextContent("Page 1 of 3 · 45 posts");
    expect(within(nav).getByRole("link", { name: /next/i }).getAttribute("href")).toContain("page=2");
    expect(within(nav).queryByRole("link", { name: /previous/i })).not.toBeInTheDocument();
  });

  it("page 2 has Previous (back to page 1) and Next", async () => {
    search = `${BASE_SEARCH}&page=2`;
    serve({ total: 45 });
    renderWithClient(<GmbWorkspace />);
    const nav = await screen.findByRole("navigation", { name: /posts pagination/i });
    expect(within(nav).getByRole("link", { name: /previous/i }).getAttribute("href")).not.toContain("page=");
    expect(within(nav).getByRole("link", { name: /next/i }).getAttribute("href")).toContain("page=3");
  });

  it("a page past the end offers a way back to page 1", async () => {
    search = `${BASE_SEARCH}&page=9`;
    serve({ posts: [], total: 3 });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No posts on this page")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /first page/i })).toBeInTheDocument();
  });

  it("switching location uses that location's own post list", async () => {
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () =>
        HttpResponse.json(envelope([makeLocation({ id: "loc-1", display_name: "One" }), makeLocation({ id: "loc-2", display_name: "Two" })])),
      ),
      http.get(`${GMB_BASE}/gmb/locations/:id/posts`, ({ params }) => pageResponse([makePost({ id: `p-${params.id}`, title: `Post of ${params.id}`, gmb_location_id: String(params.id) })], 1, 1)),
      http.get(`${GMB_BASE}/gmb/locations/:id/context`, () => HttpResponse.json(envelope(null))),
      http.get(`${GMB_BASE}/gmb/locations/:id/automation`, () => HttpResponse.json(envelope(makeAutomation()))),
    );
    search = "account=acc-1&section=posts&location=loc-2";
    renderWithClient(<GmbWorkspace />);
    expect((await screen.findAllByText("Post of loc-2")).length).toBeGreaterThan(0);
    expect(seen).toContain("GET /locations/loc-2/posts");
    expect(seen).not.toContain("GET /locations/loc-1/posts");
  });
});

describe("Generate", () => {
  it("Generate post → form → generated post opens in the detail from cache (no extra GET) with no publish yet", async () => {
    serve({ posts: [] , total: 0 });
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/posts/generate`, () =>
        HttpResponse.json(envelope(makePost({ id: "post-new", title: "Fresh AI post", body: "Fresh AI body text here." }))),
      ),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: /generate post/i }));
    await userEvent.type(screen.getByLabelText(/^topic/i), "Autumn");
    await userEvent.click(screen.getAllByRole("button", { name: "Generate post" }).at(-1)!);

    expect(await screen.findByText("Fresh AI body text here.")).toBeInTheDocument();
    expect(replace.mock.calls.at(-1)?.[0]).toContain("post=post-new");
    expect(count("GET /posts/post-new")).toBe(0);
    expect(screen.queryByRole("button", { name: /publish/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve post" })).toBeInTheDocument();
    expectOnlyLocationIdsStored(["post-new", "Autumn", "Fresh AI"]); // no post id, typed topic or generated text
  });

  it("Cancel closes the generate form without any request", async () => {
    serve();
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: /generate post/i }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText(/^post type/i)).not.toBeInTheDocument();
    expect(seen.filter((s) => s.startsWith("POST"))).toEqual([]);
  });
});

describe("Post detail in the workspace", () => {
  it("opens one post and hides the list (no list fetch while a post is open)", async () => {
    search = `${BASE_SEARCH}&post=post-1`;
    serve();
    server.use(http.get(`${GMB_BASE}/gmb/posts/post-1`, () => HttpResponse.json(envelope(makePost({ workflow_status: "EDITED", edited_body: "The edited body text." })))));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("The edited body text.")).toBeInTheDocument();
    expect(count("GET /locations/loc-1/posts")).toBe(0);
    expect(screen.getByRole("link", { name: /all posts/i }).getAttribute("href")).not.toContain("post=");
  });

  it("an expired/missing post (404): 'no longer available', closes the detail, returns to a refetched list, no error banner, nothing stored", async () => {
    search = `${BASE_SEARCH}&post=post-gone`;
    serve({ posts: [makePost({ id: "post-here", title: "Still here" })] });
    server.use(http.get(`${GMB_BASE}/gmb/posts/post-gone`, () => HttpResponse.json(errorEnvelope("Post not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 })));
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    renderWithClient(<GmbWorkspace />);

    expect((await screen.findAllByText("Still here")).length).toBeGreaterThan(0);
    expect(screen.getByRole("status")).toHaveTextContent("This post is no longer available.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const lastUrl = replace.mock.calls.at(-1)?.[0] as string;
    expect(lastUrl).not.toContain("post=");
    expect(lastUrl).toContain("location=loc-1");
    expectOnlyLocationIdsStored(["post-gone", "post-here"]);
    expectOnlyLocationKeysWritten(setItem.mock.calls);

    await userEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(screen.queryByText("This post is no longer available.")).not.toBeInTheDocument();
    setItem.mockRestore();
  });
});
