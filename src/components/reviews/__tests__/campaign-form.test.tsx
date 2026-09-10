import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import { CampaignForm } from "@/components/reviews/campaign-form";

beforeEach(() => setAuthenticated());

describe("CampaignForm (O-04)", () => {
  it("creates a campaign with the chosen placement", async () => {
    let sent: Record<string, unknown> = {};
    server.use(
      http.post(`${REVIEW_BASE}/review/locations/loc1/campaigns`, async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(envelope({ id: "c1", name: "Front desk", campaign_type: sent.campaign_type }));
      }),
    );
    const onSaved = vi.fn();
    renderWithClient(<CampaignForm locationId="loc1" onSaved={onSaved} onCancel={() => {}} />);

    await userEvent.type(screen.getByLabelText(/campaign name/i), "Front desk");
    await userEvent.selectOptions(screen.getByLabelText(/placement/i), "RECEPTION");
    await userEvent.click(screen.getByRole("button", { name: /create campaign/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent).toEqual({ name: "Front desk", campaign_type: "RECEPTION" });
  });

  it("validates a malformed Google URL client-side", async () => {
    renderWithClient(<CampaignForm locationId="loc1" onSaved={vi.fn()} onCancel={() => {}} />);
    await userEvent.type(screen.getByLabelText(/campaign name/i), "X");
    await userEvent.type(screen.getByLabelText(/google review url/i), "notaurl");
    await userEvent.click(screen.getByRole("button", { name: /create campaign/i }));
    expect(await screen.findByText(/full url starting with http/i)).toBeInTheDocument();
  });

  it("maps a 422 from the API onto the name field", async () => {
    server.use(
      http.post(`${REVIEW_BASE}/review/locations/loc1/campaigns`, () =>
        HttpResponse.json(errorEnvelope("Validation failed", [{ field: "name", message: "Too long" }]), { status: 422 }),
      ),
    );
    const onSaved = vi.fn();
    renderWithClient(<CampaignForm locationId="loc1" onSaved={onSaved} onCancel={() => {}} />);
    await userEvent.type(screen.getByLabelText(/campaign name/i), "X");
    await userEvent.click(screen.getByRole("button", { name: /create campaign/i }));
    expect(await screen.findByText(/too long/i)).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
