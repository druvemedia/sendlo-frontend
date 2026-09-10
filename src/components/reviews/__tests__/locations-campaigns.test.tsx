import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/reviews",
  useSearchParams: () => new URLSearchParams(search),
}));

import { LocationsPanel } from "@/components/reviews/locations-panel";

const loc = (over: Record<string, unknown> = {}) => ({
  id: "loc1",
  business_id: "b1",
  name: "Downtown",
  address: "1 High St",
  area_served: "City",
  google_review_url: "https://g.page/r/x",
  is_active: true,
  created_at: "",
  updated_at: "",
  ...over,
});
const camp = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  location_id: "loc1",
  name: "Front desk",
  campaign_type: "RECEPTION",
  public_token: "tok",
  public_review_url: "https://sendlo.one/r/tok",
  google_review_url: null,
  effective_google_review_url: "https://g.page/r/x",
  is_active: true,
  settings: {},
  created_at: "",
  updated_at: "",
  ...over,
});

beforeEach(() => {
  replace.mockClear();
  search = "";
  setAuthenticated();
});

describe("LocationsPanel + drill-down (O-03 / O-04 / O-05)", () => {
  it("empty → add a location → creates it and navigates into it", async () => {
    let created = false;
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/locations`, () =>
        HttpResponse.json(envelope(created ? [loc()] : [])),
      ),
      http.post(`${REVIEW_BASE}/review/businesses/b1/locations`, async ({ request }) => {
        const body = (await request.json()) as { name: string };
        created = true;
        return HttpResponse.json(envelope(loc({ name: body.name })));
      }),
    );
    renderWithClient(<LocationsPanel businessId="b1" />);

    await userEvent.click(await screen.findByRole("button", { name: /add a location|add location/i }));
    await userEvent.type(screen.getByLabelText(/location name/i), "Downtown");
    await userEvent.click(screen.getByRole("button", { name: /^add location$/i }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(expect.stringContaining("location=loc1"), expect.anything()),
    );
  });

  it("lists locations as links carrying ?location=", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/locations`, () =>
        HttpResponse.json(envelope([loc(), loc({ id: "loc2", name: "Airport", is_active: false })])),
      ),
    );
    renderWithClient(<LocationsPanel businessId="b1" />);
    const link = await screen.findByRole("link", { name: /downtown/i });
    expect(link.getAttribute("href")).toContain("location=loc1");
    expect(screen.getByText(/inactive/i)).toBeInTheDocument();
  });

  it("with ?location set → shows the location detail + its campaigns list", async () => {
    search = "location=loc1";
    server.use(
      http.get(`${REVIEW_BASE}/review/locations/loc1`, () => HttpResponse.json(envelope(loc()))),
      http.get(`${REVIEW_BASE}/review/locations/loc1/campaigns`, () => HttpResponse.json(envelope([camp()]))),
    );
    renderWithClient(<LocationsPanel businessId="b1" />);
    expect(await screen.findByRole("heading", { name: /downtown/i })).toBeInTheDocument();
    const campaigns = await screen.findByRole("region", { name: /campaigns/i });
    expect(within(campaigns).getByRole("link", { name: /front desk/i })).toBeInTheDocument();
  });

  it("with ?location & ?campaign → campaign detail with General + QR tabs; activate/deactivate present", async () => {
    search = "location=loc1&campaign=c1";
    server.use(
      http.get(`${REVIEW_BASE}/review/locations/loc1`, () => HttpResponse.json(envelope(loc()))),
      http.get(`${REVIEW_BASE}/review/campaigns/c1`, () => HttpResponse.json(envelope(camp()))),
    );
    renderWithClient(<LocationsPanel businessId="b1" />);
    const region = await screen.findByRole("region", { name: /campaign: front desk/i });
    expect(within(region).getByRole("tab", { name: /general/i })).toBeInTheDocument();
    expect(within(region).getByRole("tab", { name: /qr & link/i })).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: /deactivate/i })).toBeInTheDocument();
    expect(within(region).getByText(/uses the location default/i)).toBeInTheDocument();
  });

  it("deactivating a campaign confirms first, then calls the deactivate endpoint", async () => {
    search = "location=loc1&campaign=c1";
    let deactivated = false;
    server.use(
      http.get(`${REVIEW_BASE}/review/locations/loc1`, () => HttpResponse.json(envelope(loc()))),
      http.get(`${REVIEW_BASE}/review/campaigns/c1`, () => HttpResponse.json(envelope(camp()))),
      http.post(`${REVIEW_BASE}/review/campaigns/c1/deactivate`, () => {
        deactivated = true;
        return HttpResponse.json(envelope(camp({ is_active: false })));
      }),
    );
    renderWithClient(<LocationsPanel businessId="b1" />);
    const region = await screen.findByRole("region", { name: /campaign: front desk/i });
    await userEvent.click(within(region).getByRole("button", { name: /deactivate/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/no longer active/i)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: /deactivate/i }));
    await waitFor(() => expect(deactivated).toBe(true));
  });
});
