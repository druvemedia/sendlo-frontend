import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { ServiceToggleList } from "@/components/reviews/service-toggle-list";

beforeEach(() => setAuthenticated());

const svc = (id: string, name: string, enabled: boolean, position = 0) => ({
  id,
  slug: name.toLowerCase(),
  name,
  description: null,
  position,
  is_enabled: enabled,
});

describe("ServiceToggleList (O-06)", () => {
  it("shows the no-niche state (GAP-5) when niche_id is null — no fake catalog", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/services`, () =>
        HttpResponse.json(envelope({ niche_id: null, services: [] })),
      ),
    );
    renderWithClient(<ServiceToggleList businessId="b1" />);
    expect(await screen.findByText(/no niche yet/i)).toBeInTheDocument();
    expect(screen.getByText(/GAP-5/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /edit business/i })).toHaveAttribute(
      "href",
      "/reviews/businesses/b1/edit",
    );
  });

  it("loads services, toggles, saves via PUT and clears the dirty state on success", async () => {
    let putBody: { enabled_service_ids: string[] } | null = null;
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/services`, () =>
        HttpResponse.json(
          envelope({ niche_id: "n1", services: [svc("s1", "Haircut", true, 0), svc("s2", "Colour", false, 1)] }),
        ),
      ),
      http.put(`${REVIEW_BASE}/review/businesses/b1/services`, async ({ request }) => {
        putBody = (await request.json()) as { enabled_service_ids: string[] };
        return HttpResponse.json(
          envelope({ niche_id: "n1", services: [svc("s1", "Haircut", true, 0), svc("s2", "Colour", true, 1)] }),
        );
      }),
    );
    renderWithClient(<ServiceToggleList businessId="b1" />);

    const colour = await screen.findByRole("checkbox", { name: /colour/i });
    expect(screen.getByRole("button", { name: /save changes/i })).toBeDisabled();
    await userEvent.click(colour);
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(putBody).toEqual({ enabled_service_ids: ["s1", "s2"] }));
    await waitFor(() => expect(screen.queryByText(/unsaved changes/i)).not.toBeInTheDocument());
  });

  it("Reset restores the server-enabled set", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/services`, () =>
        HttpResponse.json(envelope({ niche_id: "n1", services: [svc("s1", "Haircut", true)] })),
      ),
    );
    renderWithClient(<ServiceToggleList businessId="b1" />);
    const cb = await screen.findByRole("checkbox", { name: /haircut/i });
    await userEvent.click(cb); // now unchecked, dirty
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(screen.queryByText(/unsaved changes/i)).not.toBeInTheDocument();
  });
});
