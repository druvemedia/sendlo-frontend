import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let search = "account=acc-1&section=post-series&location=loc-1";
const replace = vi.fn((url: string) => {
  search = new URL(url, "http://x").search.slice(1);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeAccount, makeContext, makeLocation, makeSeries, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { PostSeriesPanel } from "@/components/gmb/post-series-panel";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import type { GmbPostSeries } from "@/types/gmb";

const LIST_URL = `${GMB_BASE}/gmb/locations/loc-1/post-series`;
const CONTEXT_URL = `${GMB_BASE}/gmb/locations/loc-1/context`;
const location = makeLocation({ id: "loc-1" });
const account = makeAccount({ connected: true });
const ready: ActiveGmbLocationState = { status: "ready", active: location, locations: [location], source: "url" };

function pageResponse(items: GmbPostSeries[], page: number, total: number) {
  return HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page, page_size: 20, total } });
}

beforeEach(() => {
  search = "account=acc-1&section=post-series&location=loc-1";
  setAuthenticated();
  server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(makeContext({ time_zone: null })))));
});
afterEach(() => server.events.removeAllListeners());

describe("PostSeriesPanel — disconnected account", () => {
  it("shows a reconnect affordance, never fetches series", async () => {
    const seen: string[] = [];
    server.events.on("request:start", ({ request }) => seen.push(request.url));
    renderWithClient(<PostSeriesPanel account={makeAccount({ connected: false })} activeLocation={ready} onReconnect={vi.fn()} />);
    expect(screen.getByText(/disconnected/i)).toBeInTheDocument();
    expect(seen.some((u) => u.includes("/post-series"))).toBe(false);
  });
});

describe("PostSeriesPanel — list states", () => {
  it("loading, then renders rows with recurrence summary, status, timezone", async () => {
    server.use(http.get(LIST_URL, () => pageResponse([makeSeries({ id: "s-1", frequency_unit: "DAY", interval: 1, local_time: "09:00", time_zone: "America/New_York", status: "ACTIVE" })], 1, 1)));
    renderWithClient(<PostSeriesPanel account={account} activeLocation={ready} onReconnect={vi.fn()} />);
    expect(await screen.findByText(/every day at 09:00/i)).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText(/america\/new york/i)).toBeInTheDocument();
  });

  it("empty state when there are none", async () => {
    server.use(http.get(LIST_URL, () => pageResponse([], 1, 0)));
    renderWithClient(<PostSeriesPanel account={account} activeLocation={ready} onReconnect={vi.fn()} />);
    expect(await screen.findByText(/no recurring series yet/i)).toBeInTheDocument();
  });

  it("error state offers retry", async () => {
    server.use(http.get(LIST_URL, () => HttpResponse.json(errorEnvelope("boom"), { status: 500 })));
    renderWithClient(<PostSeriesPanel account={account} activeLocation={ready} onReconnect={vi.fn()} />);
    expect(await screen.findByRole("button", { name: /try again/i })).toBeInTheDocument();
  });
});

describe("PostSeriesPanel — no N+1", () => {
  it("never fetches occurrences or individual series while the list is showing", async () => {
    const seen: string[] = [];
    server.events.on("request:start", ({ request }) => seen.push(new URL(request.url).pathname));
    server.use(
      http.get(LIST_URL, () =>
        pageResponse(
          [makeSeries({ id: "s-1" }), makeSeries({ id: "s-2" }), makeSeries({ id: "s-3" })],
          1,
          3,
        ),
      ),
    );
    renderWithClient(<PostSeriesPanel account={account} activeLocation={ready} onReconnect={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3));
    expect(seen.some((p) => p.includes("/occurrences"))).toBe(false);
    expect(seen.filter((p) => p === "/gmb/post-series/s-1" || p === "/gmb/post-series/s-2" || p === "/gmb/post-series/s-3")).toEqual([]);
  });
});

describe("PostSeriesPanel — navigation to detail", () => {
  it("each row links to its series detail via the series URL param (next/link is mocked to a plain <a> in this suite — see vitest.setup.ts)", async () => {
    server.use(http.get(LIST_URL, () => pageResponse([makeSeries({ id: "s-1" })], 1, 1)));
    renderWithClient(<PostSeriesPanel account={account} activeLocation={ready} onReconnect={vi.fn()} />);
    const row = await screen.findByText(/every day at 09:00/i);
    const link = row.closest("a");
    expect(link).toHaveAttribute("href", "/gmb?account=acc-1&section=post-series&location=loc-1&series=s-1");
  });
});

describe("PostSeriesPanel — create action", () => {
  it("shows a Create series button that opens the create dialog", async () => {
    server.use(http.get(LIST_URL, () => pageResponse([], 1, 0)));
    renderWithClient(<PostSeriesPanel account={account} activeLocation={ready} onReconnect={vi.fn()} />);
    await userEvent.click(await screen.findByRole("button", { name: /create series/i }));
    expect(await screen.findByRole("dialog", { name: /create a recurring series/i })).toBeInTheDocument();
  });
});
