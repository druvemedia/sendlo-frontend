import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { ContextForm } from "@/components/reviews/context-form";
import type { BusinessContextVersionResponse } from "@/types/review";

beforeEach(() => setAuthenticated());

function version(over: Partial<BusinessContextVersionResponse> = {}): BusinessContextVersionResponse {
  return {
    id: "v1",
    business_id: "b1",
    source: "BUSINESS_OWNER",
    version: 1,
    is_active: true,
    brand_tone: "warm",
    language: "en",
    preferred_terminology: { client: "guest" },
    services: ["Haircut"],
    products: null,
    areas_served: ["North London"],
    emphasize: ["friendly staff"],
    avoid: ["cheap"],
    seo_keywords: null,
    review_writing_preferences: "Keep it short.",
    additional_instructions: null,
    created_by_user_id: "u1",
    created_by_admin_id: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...over,
  };
}

describe("ContextForm (O-09)", () => {
  it("loads the FLAT active_owner version (no `content` nesting) into the fields", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/context`, () =>
        HttpResponse.json(envelope({ versions: [version()], active_owner: version(), active_super_admin: null })),
      ),
    );
    renderWithClient(<ContextForm businessId="b1" />);
    expect(await screen.findByLabelText(/brand tone/i)).toHaveValue("warm");
    expect(screen.getByLabelText(/^language/i)).toHaveValue("en");
    expect(screen.getByLabelText(/^emphasize/i)).toHaveValue("friendly staff");
    expect(screen.getByLabelText(/preferred terminology/i)).toHaveValue("client = guest");
    expect(screen.getByText(/no super-admin overrides/i)).toBeInTheDocument();
  });

  it("saves newline-separated arrays + `k = v` terminology as a new version", async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/context`, () =>
        HttpResponse.json(envelope({ versions: [], active_owner: null, active_super_admin: null })),
      ),
      http.post(`${REVIEW_BASE}/review/businesses/b1/context`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(envelope(version({ id: "v2", version: 2 })));
      }),
    );
    renderWithClient(<ContextForm businessId="b1" />);

    await userEvent.type(await screen.findByLabelText(/brand tone/i), "calm");
    await userEvent.type(screen.getByLabelText(/^services/i), "Haircut\nColour");
    await userEvent.type(screen.getByLabelText(/preferred terminology/i), "client = guest");
    await userEvent.click(screen.getByRole("button", { name: /save as new version/i }));

    await waitFor(() => expect(body.brand_tone).toBe("calm"));
    expect(body.services).toEqual(["Haircut", "Colour"]);
    expect(body.preferred_terminology).toEqual({ client: "guest" });
  });

  it("shows version history and re-activates a prior owner version after confirm", async () => {
    let activated: string | null = null;
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/context`, () =>
        HttpResponse.json(
          envelope({
            versions: [version({ id: "v1", version: 1, is_active: false }), version({ id: "v2", version: 2, is_active: true })],
            active_owner: version({ id: "v2", version: 2, is_active: true }),
            active_super_admin: null,
          }),
        ),
      ),
      http.post(`${REVIEW_BASE}/review/businesses/b1/context/v1/activate`, () => {
        activated = "v1";
        return HttpResponse.json(envelope(version({ id: "v1", version: 1, is_active: true })));
      }),
    );
    renderWithClient(<ContextForm businessId="b1" />);

    const history = await screen.findByRole("region", { name: /version history/i });
    await userEvent.click(within(history).getByRole("button", { name: /re-activate/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /re-activate/i }));
    await waitFor(() => expect(activated).toBe("v1"));
  });

  it("renders an active super-admin override as read-only with a precedence warning", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/context`, () =>
        HttpResponse.json(
          envelope({
            versions: [version()],
            active_owner: version(),
            active_super_admin: version({ id: "sa1", source: "SUPER_ADMIN", brand_tone: "formal" }),
          }),
        ),
      ),
    );
    renderWithClient(<ContextForm businessId="b1" />);
    const sa = await screen.findByRole("region", { name: /super-admin context/i });
    expect(within(sa).getByText(/super-admin version wins/i)).toBeInTheDocument();
    expect(within(sa).getByText("formal")).toBeInTheDocument();
  });
});
