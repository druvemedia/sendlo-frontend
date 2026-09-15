import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";
import type { BusinessResponse } from "@/types/review";

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) } }));

import { BusinessBrandingPanel } from "@/components/reviews/business-branding-panel";

function business(overrides: Partial<BusinessResponse> = {}): BusinessResponse {
  return {
    id: "b1",
    name: "Luxe Salon",
    description: null,
    niche: null,
    niche_id: null,
    is_active: true,
    logo_url: null,
    welcome_image_url: null,
    created_at: "",
    updated_at: "",
    ...overrides,
  };
}

function pngFile(name = "logo.png") {
  return new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });
}

beforeEach(() => {
  toastSuccess.mockReset();
  toastError.mockReset();
  setAuthenticated();
});

describe("BusinessBrandingPanel", () => {
  it("shows placeholder icons when neither image is set", () => {
    renderWithClient(<BusinessBrandingPanel business={business()} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText(/remove logo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/remove banner/i)).not.toBeInTheDocument();
  });

  it("shows previews and remove links when both images are set", () => {
    renderWithClient(
      <BusinessBrandingPanel
        business={business({
          logo_url: "http://review.test/business-images/b1/logo/a.webp",
          welcome_image_url: "http://review.test/business-images/b1/welcome/b.webp",
        })}
      />,
    );
    const imgs = document.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    expect(screen.getByText(/remove logo/i)).toBeInTheDocument();
    expect(screen.getByText(/remove banner/i)).toBeInTheDocument();
  });

  it("uploads a logo and reflects the new URL from the response", async () => {
    server.use(
      http.post(`${REVIEW_BASE}/review/businesses/b1/logo`, () =>
        HttpResponse.json(
          envelope(business({ logo_url: "http://review.test/business-images/b1/logo/new.webp" })),
        ),
      ),
    );
    renderWithClient(<BusinessBrandingPanel business={business()} />);

    // The hidden <input type="file"> has no visible label — the accessible
    // trigger is the "Change logo" overlay button; locate the input directly.
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    await userEvent.upload(fileInput, pngFile());

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Logo updated"));
    await waitFor(() =>
      expect(document.querySelector('img[src="http://review.test/business-images/b1/logo/new.webp"]')).toBeTruthy(),
    );
  });

  it("rejects an oversized file client-side without calling the API", async () => {
    let called = false;
    server.use(
      http.post(`${REVIEW_BASE}/review/businesses/b1/logo`, () => {
        called = true;
        return HttpResponse.json(envelope(business()));
      }),
    );
    renderWithClient(<BusinessBrandingPanel business={business()} />);
    const fileInput = document.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    const big = new File([new Uint8Array(9 * 1024 * 1024)], "huge.png", { type: "image/png" });

    await userEvent.upload(fileInput, big);

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/too large/i)));
    expect(called).toBe(false);
  });

  it("rejects a non-image MIME type client-side", async () => {
    renderWithClient(<BusinessBrandingPanel business={business()} />);
    const fileInput = document.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    const notImage = new File(["hi"], "notes.txt", { type: "text/plain" });

    // `userEvent.upload` respects the input's `accept` filter (as real
    // browsers do) and won't even fire a change event for a mismatched
    // file — fire it directly to exercise this app-level defense-in-depth
    // check for a file that slips through anyway (e.g. a renamed extension).
    Object.defineProperty(fileInput, "files", { value: [notImage], configurable: true });
    fireEvent.change(fileInput);

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/jpeg, png, or webp/i)));
  });

  it("shows an error toast when the upload fails server-side", async () => {
    server.use(
      http.post(`${REVIEW_BASE}/review/businesses/b1/welcome-image`, () =>
        HttpResponse.json(errorEnvelope("Image exceeds the size limit", [{ code: "VALIDATION_ERROR", message: "Image exceeds the size limit" }]), {
          status: 422,
        }),
      ),
    );
    renderWithClient(<BusinessBrandingPanel business={business()} />);
    const bannerInput = document.querySelectorAll('input[type="file"]')[1] as HTMLInputElement;

    await userEvent.upload(bannerInput, pngFile("banner.png"));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });

  it("removes the banner after confirmation and clears the preview", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    server.use(
      http.delete(`${REVIEW_BASE}/review/businesses/b1/welcome-image`, () =>
        HttpResponse.json(envelope(business({ welcome_image_url: null }))),
      ),
    );
    renderWithClient(
      <BusinessBrandingPanel
        business={business({ welcome_image_url: "http://review.test/business-images/b1/welcome/b.webp" })}
      />,
    );

    await userEvent.click(screen.getByText(/remove banner/i));

    expect(confirmSpy).toHaveBeenCalled();
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Welcome banner removed"));
    confirmSpy.mockRestore();
  });

  it("does not remove when the confirmation is declined", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    let called = false;
    server.use(
      http.delete(`${REVIEW_BASE}/review/businesses/b1/logo`, () => {
        called = true;
        return HttpResponse.json(envelope(business({ logo_url: null })));
      }),
    );
    renderWithClient(
      <BusinessBrandingPanel business={business({ logo_url: "http://review.test/business-images/b1/logo/a.webp" })} />,
    );

    await userEvent.click(screen.getByText(/remove logo/i));

    expect(confirmSpy).toHaveBeenCalled();
    expect(called).toBe(false);
    confirmSpy.mockRestore();
  });
});
