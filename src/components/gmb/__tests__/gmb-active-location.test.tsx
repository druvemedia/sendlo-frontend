import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  expectOnlyLocationIdsStored,
  makeAccount,
  makeAutomation,
  makeContext,
  makeLocation,
  makePost,
  makeQueryClient,
  makeReview,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import type { GmbAccount, GmbLocation, GmbPost, GmbReview } from "@/types/gmb";

// The real Base UI popover can't open in jsdom (it needs layout); Playwright covers the real one.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

/** A router whose `replace` really changes the URL the hooks read, and re-renders them. */
const nav = vi.hoisted(() => {
  let search = "";
  const listeners = new Set<() => void>();
  const replaced: string[] = [];
  const router = {
    push: () => {},
    refresh: () => {},
    replace: (url: string) => {
      replaced.push(url);
      search = new URL(url, "http://x").search.slice(1);
      listeners.forEach((l) => l());
    },
  };
  return {
    router,
    replaced,
    get: () => search,
    set: (next: string) => {
      search = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
});
vi.mock("next/navigation", async () => {
  const React = await import("react");
  return {
    useRouter: () => nav.router,
    usePathname: () => "/gmb",
    useSearchParams: () => {
      const s = React.useSyncExternalStore(nav.subscribe, nav.get, nav.get);
      return React.useMemo(() => new URLSearchParams(s), [s]);
    },
  };
});

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const ACC1 = makeAccount({ id: "acc-1", email: "owner@business.com" });
const ACC2 = makeAccount({ id: "acc-2", email: "second@business.com", google_user_id: "g2" });

const loc = (id: string, name: string, over: Partial<GmbLocation> = {}) =>
  makeLocation({ id, display_name: name, address: `${name} Road, Navi Mumbai`, enabled: true, ...over });

const VASHI = loc("loc-1", "Skyra — Vashi");
const KOPAR = loc("loc-2", "Skyra — Koperkhairane");
const NERUL = loc("loc-3", "Skyra — Nerul", { enabled: false });

const seen: string[] = [];
const count = (prefix: string) => seen.filter((s) => s.startsWith(prefix)).length;
const posted: { path: string; body: unknown }[] = [];

interface Backend {
  accounts?: GmbAccount[];
  locations?: Record<string, GmbLocation[]>;
  reviews?: Record<string, GmbReview[]>;
  posts?: Record<string, GmbPost[]>;
  /** ms to hold a location's review/post list, to observe the loading window. */
  slow?: Record<string, number>;
  reviewTotal?: Record<string, number>;
}

function paged<T>(items: T[], page: number, total = items.length) {
  return HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page, page_size: 20, total } });
}

function serve(b: Backend = {}) {
  const locations = b.locations ?? { "acc-1": [VASHI, KOPAR, NERUL] };
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope(b.accounts ?? [ACC1]))),
    http.get(`${GMB_BASE}/gmb/accounts/:accountId/locations`, ({ params }) => HttpResponse.json(envelope(locations[String(params.accountId)] ?? []))),
    http.get(`${GMB_BASE}/gmb/locations/:id/reviews`, async ({ params, request }) => {
      await delay(b.slow?.[String(params.id)] ?? 0);
      const id = String(params.id);
      return paged(b.reviews?.[id] ?? [], Number(new URL(request.url).searchParams.get("page")), b.reviewTotal?.[id]);
    }),
    http.get(`${GMB_BASE}/gmb/locations/:id/posts`, async ({ params, request }) => {
      await delay(b.slow?.[String(params.id)] ?? 0);
      return paged(b.posts?.[String(params.id)] ?? [], Number(new URL(request.url).searchParams.get("page")));
    }),
    http.get(`${GMB_BASE}/gmb/locations/:id/context`, ({ params }) =>
      HttpResponse.json(envelope(makeContext({ gmb_location_id: String(params.id), business_name: `Context of ${params.id}` }))),
    ),
    http.get(`${GMB_BASE}/gmb/locations/:id/automation`, ({ params }) =>
      HttpResponse.json(envelope(makeAutomation({ gmb_location_id: String(params.id) }))),
    ),
    http.post(`${GMB_BASE}/gmb/locations/:id/sync`, () => HttpResponse.json(envelope({ queued: true }))),
    http.post(`${GMB_BASE}/gmb/locations/:id/posts/generate`, async ({ params, request }) => {
      posted.push({ path: `/locations/${params.id}/posts/generate`, body: await request.json() });
      return HttpResponse.json(envelope(makePost({ id: "post-new", gmb_location_id: String(params.id), title: "Fresh AI post" })));
    }),
  );
}

/** `comment` is the visible marker; the reviewer name is different so each marker appears exactly once. */
const review = (id: string, comment: string, locationId: string) =>
  makeReview({ id, comment, gmb_location_id: locationId, reviewer_display_name: `Reviewer ${id}` });
const post = (id: string, title: string, locationId: string) => makePost({ id, title, gmb_location_id: locationId });

const trigger = () => screen.findByRole("button", { name: /switch location\. current location/i });
const rows = () => within(screen.getByRole("list", { name: "Locations" })).getAllByRole("button");
const stored = (accountId = "acc-1") => window.localStorage.getItem(`sendlo_gmb_active_location_${accountId}`);
const lastUrl = () => new URL(nav.replaced.at(-1) ?? "/gmb", "http://x").searchParams;

async function switchTo(name: string | RegExp) {
  await userEvent.click(await trigger());
  await userEvent.click(within(screen.getByRole("list", { name: "Locations" })).getByRole("button", { name }));
}

beforeEach(() => {
  nav.replaced.length = 0;
  nav.set("account=acc-1&section=reviews");
  seen.length = 0;
  posted.length = 0;
  window.localStorage.clear();
  window.sessionStorage.clear();
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

/* ================================================================ A. single location */

describe("one location", () => {
  const backend = (): Backend => ({
    locations: { "acc-1": [VASHI] },
    reviews: { "loc-1": [review("r1", "Alice", "loc-1")] },
    posts: { "loc-1": [post("p1", "Vashi diwali offer", "loc-1")] },
  });

  it("is selected automatically: Reviews opens straight onto it, with no picker and no switcher", async () => {
    serve(backend());
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText(/choose a location/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /all locations/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /switch location/i })).not.toBeInTheDocument();
    // …but the header still says which location this is
    expect(screen.getByRole("group", { name: "Active location: Skyra — Vashi" })).toHaveTextContent("Skyra — Vashi Road, Navi Mumbai");
    await waitFor(() => expect(lastUrl().get("location")).toBe("loc-1"));
  });

  it("Posts opens directly too", async () => {
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    await userEvent.click(screen.getByRole("button", { name: "Posts" }));
    expect((await screen.findAllByText("Vashi diwali offer")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/choose a location/i)).not.toBeInTheDocument();
    await waitFor(() => expect(nav.get()).toContain("location=loc-1"));
    expect(nav.get()).toContain("section=posts");
  });

  it("the Locations tab still lists it for management, marked as current", async () => {
    nav.set("account=acc-1");
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    const list = await screen.findByRole("list");
    expect(within(list).getByText("Skyra — Vashi")).toBeInTheDocument();
    expect(within(list).getByText("Current")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disable Skyra — Vashi" })).toBeInTheDocument(); // management stays
  });
});

/* ============================================================= B. multiple locations */

describe("two or more locations", () => {
  const backend = (): Backend => ({
    reviews: {
      "loc-1": [review("r1", "Alice", "loc-1")],
      "loc-2": [review("r2", "Bob", "loc-2")],
    },
    reviewTotal: { "loc-1": 45 },
  });

  it("opens the first usable location directly and offers a compact switcher listing all of them", async () => {
    serve(backend());
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText(/choose a location/i)).not.toBeInTheDocument();
    expect(await trigger()).toHaveTextContent("Skyra — Vashi");

    await userEvent.click(await trigger());
    const r = rows();
    expect(r).toHaveLength(3); // including the not-enabled one
    expect(r[0]).toHaveAttribute("aria-current", "true"); // the active location is checked
    expect(within(r[0]).getByText("Current location")).toBeInTheDocument();
    expect(within(r[2]).getByText("Not enabled")).toBeInTheDocument();
    expect(r.filter((b) => b.getAttribute("aria-current") === "true")).toHaveLength(1);
  });

  it("skips a not-enabled first location when choosing the default", async () => {
    serve({ ...backend(), locations: { "acc-1": [loc("loc-9", "Disabled First", { enabled: false }), KOPAR] }, reviews: { "loc-2": [review("r2", "Bob", "loc-2")] } });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(await trigger()).toHaveTextContent("Skyra — Koperkhairane");
  });

  it("selecting another location updates ?location=, clears review/post/page, remembers it, and shows THAT location's data", async () => {
    nav.set("account=acc-1&section=reviews&location=loc-1&page=2");
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();

    await switchTo(/koperkhairane/i);

    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    const url = new URLSearchParams(nav.get());
    expect(url.get("location")).toBe("loc-2");
    expect(url.get("section")).toBe("reviews");
    expect(url.has("page")).toBe(false);
    expect(url.has("review")).toBe(false);
    expect(stored()).toBe("loc-2");
    expect(await trigger()).toHaveTextContent("Skyra — Koperkhairane");
    // the selected id — not a name or a position — is what the API is called with
    expect(seen).toContain("GET /locations/loc-2/reviews");
    expectOnlyLocationIdsStored(["r1", "r2", "Alice", "Bob"]);
  });

  it("switching never re-runs live discovery (rate-limited): the list is already cached", async () => {
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    await switchTo(/koperkhairane/i);
    await screen.findByText("Bob");
    expect(count("GET /accounts/acc-1/locations")).toBe(1);
  });

  it("keeps the location across tab changes", async () => {
    serve({ ...backend(), posts: { "loc-2": [post("p2", "Koper post", "loc-2")] } });
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    await switchTo(/koperkhairane/i);
    await screen.findByText("Bob");

    await userEvent.click(screen.getByRole("button", { name: "Posts" }));
    expect((await screen.findAllByText("Koper post")).length).toBeGreaterThan(0);
    expect(new URLSearchParams(nav.get()).get("location")).toBe("loc-2");
    expect(seen).not.toContain("GET /locations/loc-1/posts");
  });
});

/* ================================================================= C. persistence */

describe("remembering the last-used location", () => {
  const backend = (): Backend => ({
    reviews: { "loc-1": [review("r1", "Alice", "loc-1")], "loc-2": [review("r2", "Bob", "loc-2")] },
  });

  it("a reload (fresh mount, no ?location=) restores the remembered location", async () => {
    serve(backend());
    const first = renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    await switchTo(/koperkhairane/i);
    await screen.findByText("Bob");
    first.unmount();

    nav.set("account=acc-1&section=reviews"); // the URL a user lands on with a bare bookmark
    renderWithClient(<GmbWorkspace />, makeQueryClient());
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(await trigger()).toHaveTextContent("Skyra — Koperkhairane");
  });

  it("an explicit ?location= beats the remembered one", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "loc-2");
    nav.set("account=acc-1&section=reviews&location=loc-1");
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(seen).not.toContain("GET /locations/loc-2/reviews");
  });

  it("a stale remembered id falls back to the default and is cleaned up — its data is never requested", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "loc-deleted");
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(seen.some((s) => s.includes("loc-deleted"))).toBe(false);
    await waitFor(() => expect(stored()).toBe("loc-1")); // replaced by the now-valid URL choice, not left stale
  });

  it("another account's remembered location never applies (account isolation)", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "loc-2");
    nav.set("account=acc-2&section=reviews");
    const b2 = loc("b-1", "Second Account Cafe", { gmb_account_id: "acc-2" });
    serve({
      accounts: [ACC1, ACC2],
      locations: { "acc-1": [VASHI, KOPAR], "acc-2": [b2, loc("loc-2", "Impostor with A's id", { gmb_account_id: "acc-2", enabled: false })] },
      reviews: { "b-1": [review("rb", "Second Bob", "b-1")], "loc-2": [review("rx", "Should not appear", "loc-2")] },
    });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Second Bob")).toBeInTheDocument();
    expect(screen.queryByText("Should not appear")).not.toBeInTheDocument();
    expect(stored("acc-1")).toBe("loc-2"); // A's choice untouched
    expect(stored("acc-2")).toBe("b-1"); // B remembers ITS OWN location — never A's "loc-2"
  });

  it("switching Google account resolves the NEW account's own location (nothing carried over, param cleared)", async () => {
    serve({
      accounts: [ACC1, ACC2],
      locations: { "acc-1": [VASHI, KOPAR], "acc-2": [loc("b-1", "Second Account Cafe", { gmb_account_id: "acc-2" })] },
      reviews: { "loc-1": [review("r1", "Alice", "loc-1")], "b-1": [review("rb", "Second Bob", "b-1")] },
    });
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");

    // With two Google accounts the account switcher is shown; its link drops ?location=.
    await userEvent.click(screen.getByRole("button", { name: /owner@business\.com/ }));
    const href = screen.getByRole("link", { name: /second@business\.com/ }).getAttribute("href")!;
    const target = new URL(href, "http://x").searchParams;
    expect(target.get("account")).toBe("acc-2");
    expect(target.has("location")).toBe(false);

    act(() => nav.set(target.toString()));
    expect(await screen.findByText("Second Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    await waitFor(() => expect(new URLSearchParams(nav.get()).get("location")).toBe("b-1"));
    expect(seen).toContain("GET /locations/b-1/reviews"); // the new account's own location…
    expect(seen.filter((s) => s.includes("/locations/loc-2/"))).toEqual([]); // …and none of the old account's others
  });

  it("only one Google account: no account switcher — just a quiet label", async () => {
    serve(backend());
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    expect(screen.queryByRole("button", { name: /owner@business\.com/ })).not.toBeInTheDocument();
    expect(screen.getByText(/google account ·/i)).toBeInTheDocument();
    expect(screen.getAllByText("owner@business.com").length).toBeGreaterThan(0);
  });
});

/* ================================================================= D. many locations */

describe("many locations", () => {
  const many = Array.from({ length: 25 }, (_, i) => loc(`m-${i}`, `Branch ${i}`, { address: `${i} Link Rd, ${i % 5 === 0 ? "Thane" : "Pune"}` }));

  it("lists each once, searches client-side, and selecting a filtered row uses its id", async () => {
    serve({ locations: { "acc-1": many }, reviews: { "m-0": [review("r0", "First", "m-0")], "m-15": [review("r15", "Fifteenth", "m-15")] } });
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("First");
    const discoveries = count("GET /accounts/acc-1/locations");

    await userEvent.click(await trigger());
    expect(rows()).toHaveLength(25);
    expect(new Set(rows().map((b) => b.textContent)).size).toBe(25);
    expect(rows().filter((b) => b.getAttribute("aria-current") === "true")).toHaveLength(1);

    await userEvent.type(screen.getByRole("searchbox", { name: "Search locations" }), "branch 15");
    expect(rows()).toHaveLength(1);
    await userEvent.click(rows()[0]);
    expect(await screen.findByText("Fifteenth")).toBeInTheDocument();
    expect(new URLSearchParams(nav.get()).get("location")).toBe("m-15");
    expect(count("GET /accounts/acc-1/locations")).toBe(discoveries); // searching made no discovery call
  });

  it("a duplicated id in the API response never yields a duplicate row", async () => {
    serve({ locations: { "acc-1": [VASHI, KOPAR, { ...VASHI }] }, reviews: { "loc-1": [review("r1", "Alice", "loc-1")] } });
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    await userEvent.click(await trigger());
    expect(rows()).toHaveLength(2);
  });
});

/* ========================================================== E. location-switch safety */

describe("switching locations never carries state or data across", () => {
  it("a half-written Generate-post form does not survive a switch, and the next post is generated for the NEW location", async () => {
    nav.set("account=acc-1&section=posts&location=loc-1");
    serve({ posts: { "loc-1": [], "loc-2": [] } });
    renderWithClient(<GmbWorkspace />);

    await userEvent.click(await screen.findByRole("button", { name: /generate post/i }));
    await userEvent.type(screen.getByLabelText(/^topic/i), "Secret Vashi topic");
    expect(screen.getByLabelText(/^topic/i)).toHaveValue("Secret Vashi topic");

    await switchTo(/koperkhairane/i);

    await waitFor(() => expect(screen.queryByLabelText(/^topic/i)).not.toBeInTheDocument()); // the form is gone…
    expect(screen.queryByDisplayValue("Secret Vashi topic")).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: /generate post/i }));
    expect(screen.getByLabelText(/^topic/i)).toHaveValue(""); // …and a fresh one is empty

    await userEvent.type(screen.getByLabelText(/^topic/i), "Koper topic");
    await userEvent.click(screen.getAllByRole("button", { name: "Generate post" }).at(-1)!);
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0].path).toBe("/locations/loc-2/posts/generate");
    expect(JSON.stringify(posted[0].body)).toContain("Koper topic");
    expect(JSON.stringify(posted[0].body)).not.toContain("Secret Vashi topic");
    expect(seen).not.toContain("POST /locations/loc-1/posts/generate");
  });

  it("review-sync state (\"Sync queued\") resets on a switch", async () => {
    serve({ reviews: { "loc-1": [review("r1", "Alice", "loc-1")], "loc-2": [review("r2", "Bob", "loc-2")] } });
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Sync reviews" }));
    expect(await screen.findByText(/sync queued/i)).toBeInTheDocument();
    expect(seen).toContain("POST /locations/loc-1/sync");

    await switchTo(/koperkhairane/i);
    await screen.findByText("Bob");
    expect(screen.queryByText(/sync queued/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sync reviews" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Sync reviews" }));
    await waitFor(() => expect(seen).toContain("POST /locations/loc-2/sync"));
    expect(count("POST /locations/loc-1/sync")).toBe(1);
  });

  it("the previous location's rows are never shown while the new location's are loading", async () => {
    serve({
      reviews: { "loc-1": [review("r1", "Alice", "loc-1")], "loc-2": [review("r2", "Bob", "loc-2")] },
      slow: { "loc-2": 250 },
    });
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");

    await switchTo(/koperkhairane/i);
    // The new location is still loading: Alice must be gone at once, replaced by a loading state.
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.getByText("Loading reviews…")).toBeInTheDocument();
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });

  it("switching back shows the first location's own cached data — not the second's", async () => {
    serve({ reviews: { "loc-1": [review("r1", "Alice", "loc-1")], "loc-2": [review("r2", "Bob", "loc-2")] } });
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Alice");
    await switchTo(/koperkhairane/i);
    await screen.findByText("Bob");
    await switchTo(/vashi/i);
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
  });

  it("location settings: typed-but-unsaved text in one location's Business context does not appear when returning to a cached location", async () => {
    nav.set("account=acc-1&section=locations&location=loc-1");
    serve();
    renderWithClient(<GmbWorkspace />);

    // Visit both so each location's context is already cached — then nothing forces the form to reload.
    await waitFor(() => expect(screen.getByLabelText("Business name")).toHaveValue("Context of loc-1"));
    await switchTo(/koperkhairane/i);
    await waitFor(() => expect(screen.getByLabelText("Business name")).toHaveValue("Context of loc-2"));

    await userEvent.type(screen.getByLabelText("Business name"), " — unsaved edit for Koperkhairane");
    expect(screen.getByLabelText("Business name")).toHaveValue("Context of loc-2 — unsaved edit for Koperkhairane");

    await switchTo(/vashi/i);

    await waitFor(() => expect(screen.getByLabelText("Business name")).toHaveValue("Context of loc-1"));
    expect(screen.queryByDisplayValue(/unsaved edit for Koperkhairane/)).not.toBeInTheDocument();
    expect(seen.filter((s) => s === "GET /locations/loc-1/context")).toHaveLength(1); // served from cache
    expect(seen).toContain("GET /locations/loc-2/automation");
  });
});

/* ============================================================ F. detail ownership safety */

describe("a review or post is only shown under the location it belongs to", () => {
  const reviewOwn = review("rev-own", "Own review text", "loc-1");
  const reviewForeign = review("rev-foreign", "Foreign review text", "loc-2");

  beforeEach(() => {
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-own`, () => HttpResponse.json(envelope(reviewOwn))),
      http.get(`${GMB_BASE}/gmb/reviews/rev-foreign`, () => HttpResponse.json(envelope(reviewForeign))),
      http.get(`${GMB_BASE}/gmb/reviews/:id/reply`, () => HttpResponse.json(envelope({ status: "none", reply: null }))),
      http.get(`${GMB_BASE}/gmb/posts/post-own`, () => HttpResponse.json(envelope(post("post-own", "Own post title", "loc-1")))),
      http.get(`${GMB_BASE}/gmb/posts/post-foreign`, () => HttpResponse.json(envelope(post("post-foreign", "Foreign post title", "loc-2")))),
    );
  });

  it("review of the selected location renders", async () => {
    nav.set("account=acc-1&section=reviews&location=loc-1&review=rev-own");
    serve({ reviews: { "loc-1": [], "loc-2": [] } });
    server.use(http.get(`${GMB_BASE}/gmb/reviews/rev-own`, () => HttpResponse.json(envelope(reviewOwn))));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Own review text")).toBeInTheDocument();
    expect(screen.queryByText(/no longer available/i)).not.toBeInTheDocument();
  });

  it("review of ANOTHER location (hand-edited URL) is not rendered, its reply is never loaded, and the detail closes", async () => {
    nav.set("account=acc-1&section=reviews&location=loc-1&review=rev-foreign");
    serve({ reviews: { "loc-1": [review("r1", "Alice", "loc-1")] } });
    server.use(http.get(`${GMB_BASE}/gmb/reviews/rev-foreign`, () => HttpResponse.json(envelope(reviewForeign))));
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("This review is no longer available.")).toBeInTheDocument();
    expect(screen.queryByText("Foreign review text")).not.toBeInTheDocument();
    expect(await screen.findByText("Alice")).toBeInTheDocument(); // back on the selected location's list
    expect(seen.filter((s) => s.includes("/reply"))).toEqual([]);
    expect(new URLSearchParams(nav.get()).has("review")).toBe(false);
    expect(new URLSearchParams(nav.get()).get("location")).toBe("loc-1");
  });

  it("post of the selected location renders", async () => {
    nav.set("account=acc-1&section=posts&location=loc-1&post=post-own");
    serve({ posts: { "loc-1": [], "loc-2": [] } });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("heading", { level: 2, name: "Own post title" })).toBeInTheDocument();
  });

  it("post of ANOTHER location is not rendered — so it can't be edited, approved or published from here", async () => {
    nav.set("account=acc-1&section=posts&location=loc-1&post=post-foreign");
    serve({ posts: { "loc-1": [post("p1", "Vashi list post", "loc-1")] } });
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("This post is no longer available.")).toBeInTheDocument();
    expect(screen.queryByText("Foreign post title")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve post|publish|edit/i })).not.toBeInTheDocument();
    expect((await screen.findAllByText("Vashi list post")).length).toBeGreaterThan(0);
    expect(new URLSearchParams(nav.get()).has("post")).toBe(false);
    expect(seen.filter((s) => s.startsWith("POST") || s.startsWith("PUT"))).toEqual([]);
  });
});

/* ============================================================ H. loading / error / empty */

describe("loading, error and empty states", () => {
  it("while locations load, Reviews shows the existing loading state (no picker, no header switcher yet)", async () => {
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([ACC1]))),
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, async () => {
        await delay(200);
        return HttpResponse.json(envelope([VASHI]));
      }),
      http.get(`${GMB_BASE}/gmb/locations/:id/reviews`, () => paged([review("r1", "Alice", "loc-1")], 1)),
    );
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Loading locations…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /switch location/i })).not.toBeInTheDocument();
    expect(await screen.findByText("Alice")).toBeInTheDocument();
  });

  it("a failed discovery is an error with Try again — never an empty or misleading list — and retry recovers", async () => {
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([ACC1]))),
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
          : HttpResponse.json(envelope([VASHI]));
      }),
      http.get(`${GMB_BASE}/gmb/locations/:id/reviews`, () => paged([review("r1", "Alice", "loc-1")], 1)),
    );
    renderWithClient(<GmbWorkspace />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/server had a problem/i);
    expect(screen.queryByText(/no locations yet/i)).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1); // never retried on its own

    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it("zero locations: Reviews and Posts show the 'No locations yet' setup state, and no URL is invented", async () => {
    serve({ locations: { "acc-1": [] } });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No locations yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /switch location/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Posts" }));
    expect(await screen.findByText("No locations yet")).toBeInTheDocument();
    expect(new URLSearchParams(nav.get()).has("location")).toBe(false);
  });

  it("a disconnected account shows the reconnect state and asks for no location at all", async () => {
    serve({ accounts: [makeAccount({ id: "acc-1", connected: false })] });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("This Google account is disconnected")).toBeInTheDocument();
    expect(count("GET /accounts/acc-1/locations")).toBe(0);
    expect(screen.queryByRole("button", { name: /switch location/i })).not.toBeInTheDocument();
  });

  it("an invalid ?location= on Reviews opens a valid location, says so, and can be dismissed", async () => {
    nav.set("account=acc-1&section=reviews&location=from-another-account");
    serve({ reviews: { "loc-1": [review("r1", "Alice", "loc-1")] } });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    const notice = await screen.findByText(/isn't on this google account/i);
    expect(notice).toBeInTheDocument();
    expect(notice.closest("[role=status]")).toHaveTextContent("Skyra — Vashi");
    expect(seen.some((s) => s.includes("from-another-account"))).toBe(false);
    expect(new URLSearchParams(nav.get()).get("location")).toBe("loc-1");

    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/isn't on this google account/i)).not.toBeInTheDocument();
  });
});
