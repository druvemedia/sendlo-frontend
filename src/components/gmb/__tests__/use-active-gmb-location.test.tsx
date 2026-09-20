import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAccount,
  makeExpiredLocation,
  makeLocation,
  makeQueryClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import type { GmbAccount, GmbLocation } from "@/types/gmb";

let search = "";
const replace = vi.fn((url: string) => {
  search = new URL(url, "http://x").search.slice(1);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { useActiveGmbLocation } from "@/components/gmb/use-active-gmb-location";

const A = makeAccount({ id: "acc-1" });
const B = makeAccount({ id: "acc-2", email: "second@business.com" });
const loc = (id: string, over: Partial<GmbLocation> = {}) =>
  makeLocation({ id, display_name: `Place ${id}`, enabled: true, ...over });

function serveLocations(accountId: string, locations: GmbLocation[] | (() => Response)) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts/${accountId}/locations`, () =>
      typeof locations === "function" ? locations() : HttpResponse.json(envelope(locations)),
    ),
  );
}

/** `setup()` uses account A; `setup(undefined)` really passes no account. */
function setup(...args: [account?: GmbAccount]) {
  const account = args.length ? args[0] : A;
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(({ acc }: { acc: GmbAccount | undefined }) => useActiveGmbLocation(acc), {
    wrapper,
    initialProps: { acc: account },
  });
}

/** Loads the hook until it has a list, then returns the ready state. */
async function ready(hook: ReturnType<typeof setup>) {
  await waitFor(() => expect(hook.result.current.status).toBe("ready"));
  const state = hook.result.current;
  if (state.status !== "ready") throw new Error("not ready");
  return state;
}

const stored = (accountId: string) => window.localStorage.getItem(`sendlo_gmb_active_location_${accountId}`);

beforeEach(() => {
  replace.mockClear();
  search = "account=acc-1&section=reviews";
  window.localStorage.clear();
  window.sessionStorage.clear();
  setAuthenticated();
});
afterEach(() => vi.restoreAllMocks());

describe("useActiveGmbLocation — resolution", () => {
  it("one location: selected automatically, nothing to choose", async () => {
    serveLocations("acc-1", [loc("only", { enabled: false })]);
    const hook = setup();
    const state = await ready(hook);
    expect(state.active.id).toBe("only");
    expect(state.locations).toHaveLength(1);
    expect(state.source).toBe("default");
  });

  it("two or more, nothing remembered: the first ENABLED, non-expired location is the default", async () => {
    serveLocations("acc-1", [loc("a", { enabled: false }), makeExpiredLocation({ id: "b", enabled: true }), loc("c"), loc("d")]);
    const state = await ready(setup());
    expect(state.active.id).toBe("c");
  });

  it("nothing usable: the first location in the list", async () => {
    serveLocations("acc-1", [loc("a", { enabled: false }), loc("b", { enabled: false })]);
    expect((await ready(setup())).active.id).toBe("a");
  });

  it("a valid ?location= wins over a remembered one", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "a");
    search = "account=acc-1&section=reviews&location=c";
    serveLocations("acc-1", [loc("a"), loc("b"), loc("c")]);
    const state = await ready(setup());
    expect(state.active.id).toBe("c");
    expect(state.source).toBe("url");
  });

  it("duplicate ids in the response are collapsed", async () => {
    serveLocations("acc-1", [loc("a"), loc("b"), loc("a")]);
    const state = await ready(setup());
    expect(state.locations.map((l) => l.id)).toEqual(["a", "b"]);
  });
});

describe("useActiveGmbLocation — states", () => {
  it("disconnected or missing account: idle, and nothing is fetched", async () => {
    let calls = 0;
    server.use(http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => (calls++, HttpResponse.json(envelope([])))));
    expect(setup(makeAccount({ connected: false })).result.current.status).toBe("idle");
    expect(setup(undefined).result.current.status).toBe("idle");
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });

  it("loading, then empty for zero locations (and no URL rewrite)", async () => {
    serveLocations("acc-1", []);
    const hook = setup();
    expect(hook.result.current.status).toBe("loading");
    await waitFor(() => expect(hook.result.current.status).toBe("empty"));
    expect(replace).not.toHaveBeenCalled();
  });

  it("a failed discovery is an error with a retry — never an empty list — and the retry works", async () => {
    let calls = 0;
    serveLocations("acc-1", () => {
      calls++;
      return calls === 1
        ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
        : HttpResponse.json(envelope([loc("a")]));
    });
    const hook = setup();
    await waitFor(() => expect(hook.result.current.status).toBe("error"));
    const failed = hook.result.current;
    if (failed.status !== "error") throw new Error("expected error");
    act(() => failed.retry());
    expect((await ready(hook)).active.id).toBe("a");
    expect(calls).toBe(2);
  });
});

describe("useActiveGmbLocation — last-used location (localStorage)", () => {
  it("restores a remembered location, but only after validating it against the fetched list", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "b");
    serveLocations("acc-1", [loc("a"), loc("b")]);
    const state = await ready(setup());
    expect(state.active.id).toBe("b");
    expect(state.source).toBe("remembered");
  });

  it("a stale remembered id is ignored, the default is used, and the stale value is removed", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "deleted-on-google");
    serveLocations("acc-1", [loc("a"), loc("b")]);
    const state = await ready(setup());
    expect(state.active.id).toBe("a");
    await waitFor(() => expect(stored("acc-1")).toBeNull());
  });

  it("garbage in storage is just another invalid id", async () => {
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "__proto__");
    serveLocations("acc-1", [loc("a")]);
    expect((await ready(setup())).active.id).toBe("a");
  });

  it("account A's remembered location never applies to account B", async () => {
    // A remembers "shared-id"; B happens to have a location with the same id as A's other one — but B's own
    // key is empty, so B resolves on its own (default), not through A's choice.
    window.localStorage.setItem("sendlo_gmb_active_location_acc-1", "a2");
    serveLocations("acc-1", [loc("a1"), loc("a2")]);
    serveLocations("acc-2", [loc("b1", { gmb_account_id: "acc-2" }), loc("a2", { gmb_account_id: "acc-2", display_name: "Impostor" })]);

    search = "account=acc-1&section=reviews";
    const hook = setup(A);
    expect((await ready(hook)).active.id).toBe("a2");

    // Switching account clears the URL's location (buildHref does this) — B resolves independently.
    search = "account=acc-2&section=reviews";
    hook.rerender({ acc: B });
    await waitFor(() => {
      const s = hook.result.current;
      expect(s.status === "ready" && s.active.id).toBe("b1");
    });
    expect(stored("acc-2")).toBeNull(); // not in B's URL yet, so nothing is written for B
    expect(stored("acc-1")).toBe("a2"); // and A's choice is untouched
  });

  it("the location in the URL is remembered; one that only resolved as the default (not in the URL yet) is not", async () => {
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=reviews";
    const hook = setup();
    await ready(hook);
    expect(stored("acc-1")).toBeNull();

    search = "account=acc-1&section=reviews&location=b";
    hook.rerender({ acc: A });
    await waitFor(() => expect(stored("acc-1")).toBe("b"));
    expect(window.localStorage.length).toBe(1); // only the location id — nothing else is stored
  });

  it("keeps the location across a tab change even when localStorage is unavailable (in-session memory)", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=reviews&location=b";
    const hook = setup();
    expect((await ready(hook)).active.id).toBe("b");

    // The Posts tab link drops ?location= (buildHref clears it on a section change).
    search = "account=acc-1&section=posts";
    hook.rerender({ acc: A });
    const state = await ready(hook);
    expect(state.active.id).toBe("b"); // never silently the default "a"
  });
});

describe("useActiveGmbLocation — URL canonicalisation", () => {
  it("Reviews / Posts get ?location=<active id> when it is missing, keeping account and section", async () => {
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=posts";
    await ready(setup());
    await waitFor(() => expect(replace).toHaveBeenCalled());
    const url = new URL(replace.mock.calls.at(-1)![0] as string, "http://x");
    expect(url.searchParams.get("location")).toBe("a");
    expect(url.searchParams.get("section")).toBe("posts");
    expect(url.searchParams.get("account")).toBe("acc-1");
  });

  it("a ?location= that isn't on the account is replaced by a valid one and flagged (never requested)", async () => {
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=reviews&location=someone-elses&review=r1&page=3";
    const hook = setup();
    await ready(hook);
    await waitFor(() => expect(hook.result.current.staleLink).toBe(true));
    const url = new URL(replace.mock.calls.at(-1)![0] as string, "http://x");
    expect(url.searchParams.get("location")).toBe("a");
    expect(url.searchParams.has("review")).toBe(false); // a location change clears the open review…
    expect(url.searchParams.has("page")).toBe(false); // …and the page
  });

  it("the Locations tab keeps its list: nothing is added, and an unknown id is simply dropped", async () => {
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=locations";
    const hook = setup();
    await ready(hook);
    await new Promise((r) => setTimeout(r, 50));
    expect(replace).not.toHaveBeenCalled();

    search = "account=acc-1&section=locations&location=nope";
    hook.rerender({ acc: A });
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(new URL(replace.mock.calls.at(-1)![0] as string, "http://x").searchParams.has("location")).toBe(false);
  });

  it("waits for ?account= to be canonical first, so the two rewrites never race", async () => {
    serveLocations("acc-1", [loc("a")]);
    search = "section=reviews"; // no account param yet
    await ready(setup());
    await new Promise((r) => setTimeout(r, 50));
    expect(replace).not.toHaveBeenCalled();
  });

  it("dismissing the stale-link notice clears it", async () => {
    serveLocations("acc-1", [loc("a")]);
    search = "account=acc-1&section=reviews&location=nope";
    const hook = setup();
    await waitFor(() => expect(hook.result.current.staleLink).toBe(true));
    act(() => hook.result.current.dismissStaleLink());
    expect(hook.result.current.staleLink).toBe(false);
  });
});

describe("useActiveGmbLocation — select()", () => {
  it("updates ?location=, clears review / post / page, keeps section, and remembers the id", async () => {
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=reviews&location=a&review=r1&post=p1&page=4";
    const hook = setup();
    const state = await ready(hook);
    replace.mockClear();

    act(() => state.select("b"));

    const url = new URL(replace.mock.calls.at(-1)![0] as string, "http://x");
    expect(url.searchParams.get("location")).toBe("b");
    expect(url.searchParams.get("section")).toBe("reviews");
    expect(url.searchParams.get("account")).toBe("acc-1");
    for (const gone of ["review", "post", "page"]) expect(url.searchParams.has(gone)).toBe(false);
    expect(stored("acc-1")).toBe("b");
  });

  it("ignores an id that is not in this account's list — nothing is navigated or stored", async () => {
    serveLocations("acc-1", [loc("a"), loc("b")]);
    search = "account=acc-1&section=reviews&location=a";
    const hook = setup();
    const state = await ready(hook);
    replace.mockClear();
    act(() => state.select("not-mine"));
    act(() => state.select("1")); // an index is not an id either
    expect(replace).not.toHaveBeenCalled();
    expect(stored("acc-1")).toBe("a");
  });
});
