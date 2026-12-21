import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessDashboard } from "@/components/analytics/business/dashboard";
import { LOCATION_IDS, gmbSamples, instagramSamples, qrSamples, sampleFor } from "@/test/business-analytics/samples";
import { envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import type { AnalyticsMetric } from "@/types/businessAnalytics";
import { server } from "../../../../../test/msw/server";

const nav = vi.hoisted(() => ({ query: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/analytics",
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));
// recharts needs a layout jsdom doesn't have; what the line shows is tested through its sentence and table.
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="plot" /> }));

const ANY = "*/api/v1/*";
let requests: URL[];
let overrides: Record<string, () => Response>;

beforeEach(() => {
  setAuthenticated();
  nav.query = "";
  nav.replace.mockClear();
  requests = [];
  overrides = {};
  server.use(
    http.get(ANY, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const path = url.pathname.replace(/^\/api\/v1/, "");
      if (overrides[path]) return overrides[path]();
      if (path === "/accounts") return HttpResponse.json(envelope([{ id: "ig", connected: true }]));
      const data = sampleFor(path, url.searchParams);
      return data === undefined ? HttpResponse.json(errorEnvelope("unmocked"), { status: 404 }) : HttpResponse.json(envelope(data));
    }),
    http.post("*/api/v1/analytics/events", () => HttpResponse.json(envelope({ accepted: 1, stored: 1 }))),
  );
});

const show = (query = "") => {
  nav.query = query;
  return renderWithClient(<BusinessDashboard />);
};
const ok = (data: unknown) => () => HttpResponse.json(envelope(data)) as Response;
const card = (name: string) => screen.findByRole("region", { name });
const asked = (path: string) => requests.filter((u) => u.pathname.endsWith(path));

function withMetric<T extends { metrics: Record<string, AnalyticsMetric> }>(data: T, key: string, over: Partial<AnalyticsMetric>): T {
  return { ...data, metrics: { ...data.metrics, [key]: { ...data.metrics[key], ...over } } };
}

describe("overview", () => {
  it("leads with impressions and customer actions, each with its source, dates and parts", async () => {
    show();
    const impressions = await card("Profile impressions");
    expect(impressions).toHaveTextContent("4,771");
    expect(impressions).toHaveTextContent("Source: Google");
    expect(impressions).toHaveTextContent("Up 12.2%");
    expect(impressions).toHaveTextContent("4,251 in 23 Oct – 18 Nov 2026");
    const actions = await card("Customer actions");
    for (const part of ["Calls", "Directions", "Website"]) expect(within(actions).getByText(part)).toBeInTheDocument();
    expect(await card("Review page opens")).toHaveTextContent("Source: Sendlo");
  });

  it("says how many locations a total covers and which one is missing", async () => {
    show();
    expect(await screen.findByText(/2 of 3 locations/)).toHaveTextContent("Google data through 18 Dec");
    expect(screen.getByText("Reconnect Google for Skyline Dental Powai", { selector: "p" })).toBeInTheDocument();
    await card("Profile impressions");
    // Said once for both leading cards, not on each.
    expect(screen.getByText(/^Incomplete: some days or locations are missing\. Data through 18 Dec/)).toBeInTheDocument();
  });

  it("shows at most three findings, most urgent first, linked to their figures", async () => {
    show("period=last_7_days");
    const list = await card("Insights");
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveTextContent("Needs attention");
    expect(links[1]).toHaveAttribute("href", expect.stringContaining("section=reviews"));
    expect(links[1]).toHaveAttribute("href", expect.stringContaining("period=last_7_days"));
  });

  it("offers the daily figures as a table with the compared day", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Show as table" }));
    const rows = within(screen.getByRole("region", { name: "Profile impressions: daily figures" })).getAllByRole("row");
    expect(rows).toHaveLength(28);
    expect(rows[1]).toHaveTextContent("22 Nov");
    expect(rows[1]).toHaveTextContent("23 Oct");
  });
});

describe("figures that aren't there", () => {
  it.each([
    ["not_reported", "Not reported"],
    ["not_synced_yet", "First sync pending"],
    ["reconnect_required", "Reconnect needed"],
    ["unavailable", "Not available"],
  ] as const)("%s is said and never shown as 0", async (state, text) => {
    overrides["/gmb/analytics/performance"] = ok(
      withMetric(gmbSamples.performance, "call_clicks", { state, current: null, previous: null, change_state: "unavailable", trend: [], compared_trend: [] }),
    );
    show("section=google");
    const calls = await card("Calls");
    expect(calls).toHaveTextContent(text);
    expect(calls.textContent).not.toMatch(/\d/);
  });

  it("explains a missing comparison instead of inventing one", async () => {
    overrides["/gmb/analytics/reviews"] = ok(
      withMetric(gmbSamples.reviews, "new_reviews", {
        previous: null, difference: null, change_pct: null, change_state: "not_enough_history", compared_trend: [],
      }),
    );
    show("section=reviews");
    const card_ = (await screen.findAllByRole("region", { name: "New reviews" }))[0];
    expect(card_).toHaveTextContent("28");
    expect(card_).toHaveTextContent("Not enough history");
    expect(card_).not.toHaveTextContent("%");
  });

  it("names the figures that are incomplete when the others aren't", async () => {
    const whole = Object.fromEntries(Object.entries(gmbSamples.performance.metrics).map(([k, m]) => [k, { ...m, state: "ok", note: null }]));
    overrides["/gmb/analytics/performance"] = ok(
      withMetric({ ...gmbSamples.performance, metrics: whole as typeof gmbSamples.performance.metrics }, "call_clicks", { state: "partial" }),
    );
    show("section=google");
    expect(await screen.findByText("Calls: incomplete, some days or locations are missing.")).toBeInTheDocument();
  });

  it("says which optional figures Google doesn't report", async () => {
    show(`section=google&location=${LOCATION_IDS.vashi}`);
    expect(await card("How customers find you")).toHaveTextContent(/Google doesn.t report bookings, menu clicks or message clicks/);
  });

  it("shows a rare search as a limit, not as a number", async () => {
    show("section=google");
    expect(await card("Search terms")).toHaveTextContent("under 30");
  });
});

describe("states", () => {
  it("asks to connect Google and still shows Sendlo's own figures", async () => {
    overrides["/gmb/analytics/locations"] = ok({ ...gmbSamples.locations, accounts: { total: 0, connected: 0 }, locations: [] });
    show();
    expect(await screen.findByText("Connect your Google Business Profile")).toBeInTheDocument();
    expect(await card("Review page opens")).toHaveTextContent("34");
    expect(asked("/gmb/analytics/performance")).toHaveLength(0);
  });

  it("asks to turn on a location when Google is connected", async () => {
    overrides["/gmb/analytics/locations"] = ok({ ...gmbSamples.locations, locations: [] });
    show("section=google");
    expect(await screen.findByRole("link", { name: "Choose locations" })).toHaveAttribute("href", "/gmb?section=locations");
  });

  it("announces a first sync", async () => {
    overrides["/gmb/analytics/locations"] = ok({
      ...gmbSamples.locations,
      locations: gmbSamples.locations.locations
        .filter((l) => l.connection === "connected")
        .map((l) => ({ ...l, performance: { ...l.performance, state: "not_synced_yet", data_through: null, synced_at: null } })),
    });
    show();
    expect(await screen.findByText("Getting your figures from Google")).toBeInTheDocument();
  });

  it("keeps the rest on screen when one service fails, and retries only that", async () => {
    overrides["/review/analytics/summary"] = () => HttpResponse.json(errorEnvelope("no", []), { status: 404 }) as Response;
    show();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("QR campaigns couldn’t be loaded");
    expect(await card("Profile impressions")).toHaveTextContent("4,771");
    const before = asked("/gmb/analytics/performance").length;
    delete overrides["/review/analytics/summary"];
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await card("Review page opens")).toHaveTextContent("34");
    expect(asked("/gmb/analytics/performance")).toHaveLength(before);
  });
});

/** What gmb-service answers while GMB_ANALYTICS_ENABLED is off: Google's profile figures aren't fetched. */
function profileFiguresOff() {
  const off = { state: "unavailable" as const, reason: "feature_disabled", data_through: null, synced_at: null, stale: false };
  const profile = ["impressions", "customer_actions", "call_clicks", "direction_requests", "website_clicks"];
  const unavailable = (m: AnalyticsMetric): AnalyticsMetric =>
    ({ ...m, state: "unavailable", current: null, previous: null, difference: null, change_pct: null, change_state: "unavailable", trend: [], compared_trend: [] });
  overrides["/gmb/analytics/locations"] = ok({
    ...gmbSamples.locations,
    google_performance_enabled: false,
    locations: gmbSamples.locations.locations.map((l) => ({ ...l, performance: off })),
  });
  overrides["/gmb/analytics/insights"] = ok({ insights: gmbSamples.insights.insights.filter((i) => i.section !== "google") });
  overrides["/gmb/analytics/compare-locations"] = ok({
    ...gmbSamples.compareLocations,
    data_through: null,
    locations: gmbSamples.compareLocations.locations.map((row) => ({
      ...row,
      location: { ...row.location, performance: off },
      metrics: Object.fromEntries(Object.entries(row.metrics).map(([k, m]) => [k, profile.includes(k) ? unavailable(m) : m])),
    })),
  });
}

const OFF_TITLE = "Google profile figures aren’t switched on yet";

describe("Google profile figures switched off", () => {
  beforeEach(profileFiguresOff);

  it("says so once on the overview, asks Google for none of them and keeps the rest", async () => {
    show();
    expect(await screen.findByText(OFF_TITLE)).toBeInTheDocument();
    expect(await card("Review page opens")).toHaveTextContent("34");
    expect(await card("New reviews")).toHaveTextContent("28");
    expect(screen.queryByRole("region", { name: "Profile impressions" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Customer actions" })).not.toBeInTheDocument();
    expect(screen.queryByText(/There is no data for these dates/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Google data through/)).not.toBeInTheDocument();
    expect(asked("/gmb/analytics/performance")).toHaveLength(0);
  });

  it("shows the notice instead of empty cards on the Google profile tab", async () => {
    show("section=google");
    expect(await screen.findByText(OFF_TITLE)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Search terms" })).not.toBeInTheDocument();
    expect(screen.queryByText("Not available")).not.toBeInTheDocument();
    expect(screen.queryByText(/There is no data for these dates/)).not.toBeInTheDocument();
    expect(asked("/gmb/analytics/performance")).toHaveLength(0);
    expect(asked("/gmb/analytics/keywords")).toHaveLength(0);
  });

  it("compares reviews and posts only, and never shows the missing figures as 0", async () => {
    show("section=compare");
    expect(await screen.findByText(OFF_TITLE)).toBeInTheDocument();
    const compare = await card("Location by location");
    const options = within(compare).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["New reviews", "Reviews replied to", "Posts published"]);
    expect(within(compare).queryByRole("columnheader", { name: "Profile impressions" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Google figures" })).not.toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "Reviews" })).toBeInTheDocument();
    expect(screen.queryByText(/There is no data for these dates|Not available/)).not.toBeInTheDocument();
    expect(asked("/gmb/analytics/performance")).toHaveLength(0);
  });

  it("doesn't promise Google's figures when asking to connect", async () => {
    overrides["/gmb/analytics/locations"] = ok({
      ...gmbSamples.locations, google_performance_enabled: false, accounts: { total: 0, connected: 0 }, locations: [],
    });
    show();
    expect(await screen.findByText("See your Google reviews and posts next to the rest of your figures.")).toBeInTheDocument();
    expect(screen.queryByText(/how often customers find you/)).not.toBeInTheDocument();
    expect(screen.queryByText(OFF_TITLE)).not.toBeInTheDocument();
  });

  it("isn't shown while the figures are switched on", async () => {
    overrides = {};
    show();
    expect(await card("Profile impressions")).toHaveTextContent("4,771");
    expect(screen.queryByText(OFF_TITLE)).not.toBeInTheDocument();
  });
});

describe("filters", () => {
  it("keeps dates, comparison and location in the address", async () => {
    show("section=reviews");
    fireEvent.change(await screen.findByRole("combobox", { name: "Location" }), { target: { value: LOCATION_IDS.vashi } });
    expect(nav.replace).toHaveBeenLastCalledWith(`/analytics?section=reviews&location=${LOCATION_IDS.vashi}`, { scroll: false });
    fireEvent.change(screen.getByRole("combobox", { name: "Dates" }), { target: { value: "this_month" } });
    expect(nav.replace).toHaveBeenLastCalledWith("/analytics?section=reviews&period=this_month", { scroll: false });
    fireEvent.change(screen.getByRole("combobox", { name: "Compare with" }), { target: { value: "year" } });
    expect(nav.replace).toHaveBeenLastCalledWith("/analytics?section=reviews&compare=year", { scroll: false });
  });

  it("asks each service for the same dates and the chosen location", async () => {
    show(`period=custom&from=2026-11-01&to=2026-11-30&compare=year&location=${LOCATION_IDS.vashi}`);
    await card("Profile impressions");
    const google = asked("/gmb/analytics/performance")[0].searchParams;
    expect(Object.fromEntries(google)).toEqual({
      period: "custom", compare: "year", date_from: "2026-11-01", date_to: "2026-11-30", location_id: LOCATION_IDS.vashi,
    });
    expect(asked("/review/analytics/summary")[0].searchParams.get("gmb_location_id")).toBe(LOCATION_IDS.vashi);
  });

  it("asks for nothing until a custom range is complete", async () => {
    show("period=custom&from=2026-11-01");
    expect(await screen.findByRole("alert")).toHaveTextContent("Pick a start and an end date.");
    expect(asked("/gmb/analytics/performance")).toHaveLength(0);
  });

  it("falls back to all locations for an id that isn't the owner's", async () => {
    show("location=somebody-elses");
    await card("Profile impressions");
    expect(asked("/gmb/analytics/performance")[0].searchParams.has("location_id")).toBe(false);
  });
});

describe("QR campaigns", () => {
  it("groups campaigns by Google location and doesn't claim to know who posted", async () => {
    show("section=qr");
    const campaigns = await card("Campaigns");
    expect(within(campaigns).getByRole("heading", { name: "Skyline Dental Vashi" })).toBeInTheDocument();
    expect(within(campaigns).getByRole("region", { name: "Not linked to a Google location" })).toHaveTextContent("Billing desk");
    expect(await card("From opening to Google")).toHaveTextContent("can’t be seen by Sendlo");
    expect(await card("How the page was opened")).toHaveTextContent("Not recorded11");
  });

  it("suggests a match but links only after Save", async () => {
    const puts: Array<{ path: string; body: unknown }> = [];
    server.use(
      http.put("*/api/v1/review/locations/:id/google-location", async ({ request }) => {
        puts.push({ path: new URL(request.url).pathname, body: await request.json() });
        return HttpResponse.json(envelope({ id: "loc", gmb_location_id: LOCATION_IDS.thane }));
      }),
    );
    show("section=qr");
    const row = within(await card("Link to Google locations")).getByRole("combobox", { name: /Skyline Dental Thane/ }).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Choose it" }));
    expect(puts).toHaveLength(0);
    fireEvent.click(within(row).getByRole("button", { name: /Save link/ }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const place = qrSamples.summary.campaigns.find((c) => c.name === "Billing desk")!;
    expect(puts[0]).toEqual({
      path: `/api/v1/review/locations/${place.location_id}/google-location`,
      body: { gmb_location_id: LOCATION_IDS.thane },
    });
  });

  it("puts the old choice back when the link couldn't be checked", async () => {
    server.use(
      http.put("*/api/v1/review/locations/:id/google-location", () => HttpResponse.json(errorEnvelope("down"), { status: 502 })),
    );
    show("section=qr");
    const select = within(await card("Link to Google locations")).getByRole("combobox", { name: /Skyline Dental Vashi/ });
    fireEvent.change(select, { target: { value: "" } });
    fireEvent.click(within(select.closest("li")!).getByRole("button", { name: /Save link/ }));
    expect(await screen.findByText(/couldn't be checked just now. Nothing was changed/)).toBeInTheDocument();
    expect(select).toHaveValue(LOCATION_IDS.vashi);
  });

  it("points to linking when the chosen location has no campaign", async () => {
    show(`section=qr&location=${LOCATION_IDS.thane}`);
    expect(await screen.findByText("No QR campaign is linked to this location")).toBeInTheDocument();
    expect(await card("Link to Google locations")).toBeInTheDocument();
  });
});

describe("Instagram", () => {
  it("names the days it counts in", async () => {
    show("section=engagement");
    expect((await screen.findAllByRole("region", { name: "Followers" }))[0]).toHaveTextContent("4,814");
    expect(screen.getByText(/follow UTC/)).toBeInTheDocument();
  });

  it("says since when nothing has run", async () => {
    const quiet = withMetric(instagramSamples.summary, "automations_run", { current: 0, previous: 0, change_state: "no_change" });
    overrides["/analytics/automation-summary"] = ok({ ...quiet, last_activity_on: "2026-08-31" });
    show("section=automation");
    expect(await screen.findByText("No automation has run since 31 Aug")).toBeInTheDocument();
  });

  it("isn't shown without a connection or history", async () => {
    overrides["/accounts"] = ok([]);
    overrides["/analytics/automation-summary"] = ok(instagramSamples.none);
    show("section=engagement");
    expect(await screen.findByText("No messaging channel connected")).toBeInTheDocument();
  });
});

describe("compare", () => {
  it("ranks the locations by the chosen figure and names the one without data", async () => {
    show("section=compare");
    const compare = await card("Location by location");
    const bars = () => within(within(compare).getAllByRole("list")[0]).getAllByRole("listitem");
    expect(bars()[0]).toHaveTextContent("Skyline Dental Vashi");
    expect(bars()[2]).toHaveTextContent("Skyline Dental PowaiReconnect needed");
    fireEvent.change(within(compare).getByRole("combobox", { name: "Figure" }), { target: { value: "posts_published" } });
    expect(bars()[0]).toHaveTextContent("Skyline Dental Vashi");
  });
});
