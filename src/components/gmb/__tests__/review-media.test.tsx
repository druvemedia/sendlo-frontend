import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { makeMediaItem } from "@/test/gmb-test-utils";
import { ReviewMedia } from "@/components/gmb/review-media";

describe("ReviewMedia (15, 39)", () => {
  it("renders nothing at all for an empty list", () => {
    const { container } = render(<ReviewMedia media={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders an image thumbnail for an IMAGE item", () => {
    const { container } = render(<ReviewMedia media={[makeMediaItem({ type: "IMAGE", thumbnail_url: "https://lh3.example/p.jpg" })]} />);
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://lh3.example/p.jpg");
  });

  it("a VIDEO item links to the original video_url and shows a play indicator", () => {
    render(
      <ReviewMedia
        media={[makeMediaItem({ type: "VIDEO", thumbnail_url: "https://lh3.example/poster.jpg", video_url: "https://lh3.example/v.mp4" })]}
      />,
    );
    const link = screen.getByRole("link", { name: /open video/i });
    expect(link).toHaveAttribute("href", "https://lh3.example/v.mp4");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("a VIDEO item with no video_url is shown but not linked (never invents a URL)", () => {
    render(<ReviewMedia media={[makeMediaItem({ type: "VIDEO", video_url: null })]} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("a thumbnail that fails to load falls back to a placeholder, never a broken image", () => {
    const { container } = render(<ReviewMedia media={[makeMediaItem({ thumbnail_url: "https://lh3.example/expired.jpg" })]} />);
    const img = container.querySelector("img") as HTMLImageElement;
    fireEvent.error(img);
    expect(container.querySelector("img")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("renders multiple items, each independently", () => {
    const { container } = render(
      <ReviewMedia
        media={[
          makeMediaItem({ thumbnail_url: "https://lh3.example/a.jpg" }),
          makeMediaItem({ thumbnail_url: "https://lh3.example/b.jpg" }),
        ]}
      />,
    );
    expect(container.querySelectorAll("img")).toHaveLength(2);
  });

  it("uses the reviewer-supplied label as the accessible name when present", () => {
    render(<ReviewMedia media={[makeMediaItem({ label: "Outdoor seating" })]} />);
    expect(screen.getByRole("img", { name: "Outdoor seating" })).toBeInTheDocument();
  });
});
