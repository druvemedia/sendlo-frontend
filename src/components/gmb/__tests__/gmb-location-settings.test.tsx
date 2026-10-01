import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAccount,
  makeAutomation,
  makeContext,
  makeExpiredLocation,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const log: string[] = [];

function serve(opts: { context?: ReturnType<typeof makeContext> | null; location?: ReturnType<typeof makeLocation> } = {}) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([opts.location ?? makeLocation()]))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/context`, () =>
      HttpResponse.json(envelope(opts.context === undefined ? makeContext() : opts.context)),
    ),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/automation`, () => HttpResponse.json(envelope(makeAutomation()))),
    // GMB-11G: the "Services & offerings" section's merged view.
    http.get(`${GMB_BASE}/gmb/locations/loc-1/services`, () =>
      HttpResponse.json(envelope({
        items: [{ name: "Espresso", description: null, source: "GOOGLE", eligible_for_auto: true, owner_service: null }],
        eligible_for_auto_count: 1, owner_services_count: 0, owner_services_limit: 100,
      })),
    ),
    http.put(`${GMB_BASE}/gmb/locations/loc-1/context`, async ({ request }) =>
      HttpResponse.json(envelope(makeContext({ ...(await request.json() as object) }))),
    ),
    http.put(`${GMB_BASE}/gmb/locations/loc-1/automation`, async ({ request }) =>
      HttpResponse.json(envelope({ gmb_location_id: "loc-1", ...(await request.json() as object) })),
    ),
  );
}

beforeEach(() => {
  replace.mockClear();
  log.length = 0;
  search = "account=acc-1&location=loc-1";
  setAuthenticated();
  server.events.on("request:start", ({ request }) => log.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("Location workspace — settings sections", () => {
  it("shows Services & offerings, loaded from its own endpoint, and says they are not added to Google", async () => {
    serve();
    renderWithClient(<GmbWorkspace />);

    const section = await screen.findByRole("region", { name: /services & offerings/i });
    expect(within(section).getByText(/not added to your google business profile/i)).toBeInTheDocument();
    expect(await within(section).findByText("Espresso")).toBeInTheDocument();
    expect(within(section).getByText("From your Google Business Profile")).toBeInTheDocument();
    expect(log).toContain("GET /locations/loc-1/services");
  });

  it("selecting a location shows Business context and Review reply automation, each loaded from its own endpoint", async () => {
    serve();
    renderWithClient(<GmbWorkspace />);

    const ctx = await screen.findByRole("region", { name: /business context/i });
    const auto = await screen.findByRole("region", { name: /review reply automation/i });
    expect(await within(ctx).findByLabelText(/^business name/i)).toHaveValue("Acme Coffee");
    expect(await within(auto).findByLabelText(/^minimum rating/i)).toHaveValue(2);
    expect(log).toContain("GET /locations/loc-1/context");
    expect(log).toContain("GET /locations/loc-1/automation");
  });

  it("each section saves independently — saving one sends one PUT to that endpoint and never touches the other or discovery", async () => {
    serve();
    renderWithClient(<GmbWorkspace />);
    const ctx = await screen.findByRole("region", { name: /business context/i });
    const auto = await screen.findByRole("region", { name: /review reply automation/i });
    const name = await within(ctx).findByLabelText(/^business name/i);
    await within(auto).findByLabelText(/^minimum rating/i);
    const discoveryGets = () => log.filter((l) => l === "GET /accounts/acc-1/locations").length;
    const before = discoveryGets();

    await userEvent.clear(name);
    await userEvent.type(name, "Acme Roasters");
    await userEvent.click(within(ctx).getByRole("button", { name: /save business context/i }));
    await within(ctx).findByRole("status");
    expect(log.filter((l) => l.startsWith("PUT"))).toEqual(["PUT /locations/loc-1/context"]);
    // the automation form is untouched and still clean
    expect(within(auto).getByRole("button", { name: /save automation settings/i })).toBeDisabled();

    const min = within(auto).getByLabelText(/^minimum rating/i);
    await userEvent.clear(min);
    await userEvent.type(min, "1");
    await userEvent.click(within(auto).getByRole("button", { name: /save automation settings/i }));
    await within(auto).findByRole("status");
    expect(log.filter((l) => l.startsWith("PUT"))).toEqual(["PUT /locations/loc-1/context", "PUT /locations/loc-1/automation"]);
    expect(within(ctx).getByLabelText(/^business name/i)).toHaveValue("Acme Roasters");
    expect(discoveryGets()).toBe(before); // saving settings never re-runs live discovery
  });

  it("a failing context save does not disturb the automation form (and vice versa)", async () => {
    serve();
    server.use(
      http.put(`${GMB_BASE}/gmb/locations/loc-1/context`, () =>
        HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 }),
      ),
    );
    renderWithClient(<GmbWorkspace />);
    const ctx = await screen.findByRole("region", { name: /business context/i });
    const auto = await screen.findByRole("region", { name: /review reply automation/i });
    const cat = await within(ctx).findByLabelText(/^category/i);
    await within(auto).findByLabelText(/^minimum rating/i);

    await userEvent.type(cat, "!");
    await userEvent.click(within(ctx).getByRole("button", { name: /save business context/i }));
    expect(await within(ctx).findByRole("alert")).toHaveTextContent(/server had a problem/i);
    expect(within(auto).queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.click(within(auto).getByRole("checkbox", { name: /automation enabled/i }));
    await userEvent.click(within(auto).getByRole("button", { name: /save automation settings/i }));
    await within(auto).findByRole("status");
    expect(within(ctx).getByLabelText(/^category/i)).toHaveValue("Coffee shop!"); // unsaved edit still there
  });

  it("no saved context yet → the section renders an empty editable form, not an error", async () => {
    serve({ context: null });
    renderWithClient(<GmbWorkspace />);
    const ctx = await screen.findByRole("region", { name: /business context/i });
    expect(await within(ctx).findByLabelText(/^business name/i)).toHaveValue("");
    expect(within(ctx).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("an EXPIRED location still shows its Sendlo-owned settings (they survive retention)", async () => {
    serve({ location: makeExpiredLocation({ id: "loc-1" }) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Profile data needs refreshing")).toBeInTheDocument();
    const ctx = await screen.findByRole("region", { name: /business context/i });
    expect(await within(ctx).findByLabelText(/^business name/i)).toHaveValue("Acme Coffee");
    expect(await screen.findByLabelText(/^minimum rating/i)).toBeInTheDocument();
  });

  it("does not load settings on the locations LIST view — only when a location is selected", async () => {
    search = "account=acc-1";
    serve();
    renderWithClient(<GmbWorkspace />);
    await screen.findAllByText("Acme Coffee");
    await new Promise((r) => setTimeout(r, 100));
    expect(log.some((l) => l.includes("/context") || l.includes("/automation"))).toBe(false);
  });

  it("a settings 404 (e.g. a stale location) shows not-found without any permission wording", async () => {
    serve();
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/context`, () =>
        HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
      ),
    );
    renderWithClient(<GmbWorkspace />);
    const ctx = await screen.findByRole("region", { name: /business context/i });
    expect(await within(ctx).findByText("Not found")).toBeInTheDocument();
    expect(ctx).not.toHaveTextContent(/permission|forbidden/i);
    await waitFor(() => expect(screen.getByLabelText(/^minimum rating/i)).toBeInTheDocument());
  });
});
