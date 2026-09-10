import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { QrPanel } from "@/components/reviews/qr-panel";
import type { CampaignResponse } from "@/types/review";

beforeEach(() => setAuthenticated());

function campaign(over: Partial<CampaignResponse> = {}): CampaignResponse {
  return {
    id: "c1",
    location_id: "loc1",
    name: "Front desk",
    campaign_type: "RECEPTION",
    public_token: "tok",
    public_review_url: "https://sendlo.one/r/tok",
    google_review_url: null,
    effective_google_review_url: "https://g.page/r/xyz",
    is_active: true,
    settings: {},
    created_at: "",
    updated_at: "",
    ...over,
  };
}

describe("QrPanel (O-05)", () => {
  it("fetches the QR as a BLOB (not JSON) and renders it via an object URL", async () => {
    const bytes = new Uint8Array([137, 80, 78, 71]); // PNG magic
    let acceptedFormat: string | null = null;
    server.use(
      http.get(`${REVIEW_BASE}/review/campaigns/c1/qr`, ({ request }) => {
        acceptedFormat = new URL(request.url).searchParams.get("format");
        return HttpResponse.arrayBuffer(bytes.buffer, { headers: { "Content-Type": "image/png" } });
      }),
    );
    const createSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:qr-1");

    renderWithClient(<QrPanel campaign={campaign()} />);

    const img = await screen.findByRole("img", { name: /qr code linking to the review page/i });
    expect(img).toHaveAttribute("src", "blob:qr-1");
    expect(acceptedFormat).toBe("png");
    expect(createSpy).toHaveBeenCalled();
    createSpy.mockRestore();
  });

  it("copies the public link to the clipboard", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/campaigns/c1/qr`, () =>
        HttpResponse.arrayBuffer(new Uint8Array([1]).buffer, { headers: { "Content-Type": "image/png" } }),
      ),
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    renderWithClient(<QrPanel campaign={campaign()} />);
    await userEvent.click(await screen.findByRole("button", { name: /copy public link/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://sendlo.one/r/tok"));
    expect(screen.getByText(/public link copied/i)).toBeInTheDocument();
  });

  it("does not fetch the QR for a paused campaign", async () => {
    const hit = vi.fn();
    server.use(
      http.get(`${REVIEW_BASE}/review/campaigns/c1/qr`, () => {
        hit();
        return HttpResponse.arrayBuffer(new Uint8Array([1]).buffer);
      }),
    );
    renderWithClient(<QrPanel campaign={campaign({ is_active: false })} />);
    expect(await screen.findByText(/campaign is paused/i)).toBeInTheDocument();
    expect(hit).not.toHaveBeenCalled();
  });
});
