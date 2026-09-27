import { describe, it, expect } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { ReviewerAvatar } from "@/components/gmb/reviewer-avatar";

// Decorative (`alt=""`) images are intentionally presentational — not in the accessibility tree —
// so these query the DOM directly rather than via `getByRole("img")`.
describe("ReviewerAvatar (11, 12, 39)", () => {
  it("renders the photo when present and the reviewer isn't anonymous", () => {
    const { container } = render(
      <ReviewerAvatar review={{ reviewer_profile_photo_url: "https://lh3.example/x.jpg", reviewer_anonymous: false }} />,
    );
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://lh3.example/x.jpg");
  });

  it("never renders a photo for an anonymous reviewer, even if one is present in the payload", () => {
    const { container } = render(
      <ReviewerAvatar review={{ reviewer_profile_photo_url: "https://lh3.example/x.jpg", reviewer_anonymous: true }} />,
    );
    expect(container.querySelector("img")).not.toBeInTheDocument();
  });

  it("falls back to a placeholder when no photo URL exists", () => {
    const { container } = render(<ReviewerAvatar review={{ reviewer_profile_photo_url: null, reviewer_anonymous: false }} />);
    expect(container.querySelector("img")).not.toBeInTheDocument();
  });

  it("falls back to the placeholder gracefully when the photo URL fails to load (expired Google URL)", () => {
    const { container } = render(
      <ReviewerAvatar review={{ reviewer_profile_photo_url: "https://lh3.example/expired.jpg", reviewer_anonymous: false }} />,
    );
    const img = container.querySelector("img") as HTMLImageElement;
    fireEvent.error(img);
    expect(container.querySelector("img")).not.toBeInTheDocument();
  });
});
