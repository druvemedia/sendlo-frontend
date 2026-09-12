import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

import { NicheSelect } from "@/components/reviews/niche-select";

beforeEach(() => setAuthenticated());

describe("NicheSelect (GAP-5)", () => {
  it("loads the catalog and lists active niches by name", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/catalog`, () =>
        HttpResponse.json(
          envelope({
            niches: [
              { id: "n1", slug: "salon", name: "Beauty Salon", is_active: true, services: [] },
              { id: "n2", slug: "resto", name: "Restaurant", is_active: true, services: [] },
            ],
          }),
        ),
      ),
    );
    renderWithClient(<NicheSelect id="niche" value={undefined} onChange={() => {}} />);
    expect(await screen.findByRole("option", { name: "Beauty Salon" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Restaurant" })).toBeInTheDocument();
  });

  it("calls onChange with the raw niche id, unmodified", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/catalog`, () =>
        HttpResponse.json(
          envelope({ niches: [{ id: "n1", slug: "salon", name: "Beauty Salon", is_active: true, services: [] }] }),
        ),
      ),
    );
    let received: string | undefined = "unset";
    renderWithClient(
      <NicheSelect id="niche" value={undefined} onChange={(v) => (received = v)} />,
    );
    const select = await screen.findByRole("combobox");
    await screen.findByRole("option", { name: "Beauty Salon" });
    await userEvent.selectOptions(select, "Beauty Salon");
    expect(received).toBe("n1");
  });

  it("shows an error with retry when the catalog fails to load", async () => {
    let calls = 0;
    server.use(
      http.get(`${REVIEW_BASE}/review/catalog`, () => {
        calls += 1;
        if (calls === 1) return HttpResponse.json(errorEnvelope("boom"), { status: 500 });
        return HttpResponse.json(envelope({ niches: [] }));
      }),
    );
    renderWithClient(<NicheSelect id="niche" value={undefined} onChange={() => {}} />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("preserves a value not present in the (active) catalog instead of clearing it", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/catalog`, () =>
        HttpResponse.json(
          envelope({ niches: [{ id: "n1", slug: "salon", name: "Beauty Salon", is_active: true, services: [] }] }),
        ),
      ),
    );
    renderWithClient(<NicheSelect id="niche" value="stale-id" onChange={() => {}} />);
    await screen.findByRole("option", { name: "Beauty Salon" });
    const select = screen.getByRole("combobox") as HTMLSelectElement;
    expect(select.value).toBe("stale-id");
    expect(screen.getByRole("option", { name: /current niche \(not in catalog\)/i })).toBeInTheDocument();
  });

  it("empty catalog with no existing value shows a disabled placeholder, not a crash", async () => {
    server.use(http.get(`${REVIEW_BASE}/review/catalog`, () => HttpResponse.json(envelope({ niches: [] }))));
    renderWithClient(<NicheSelect id="niche" value={undefined} onChange={() => {}} />);
    expect(await screen.findByText(/no niches available yet/i)).toBeInTheDocument();
  });
});
