import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PostThumbnail } from "@/components/gmb/post-thumbnail";
import { makePost } from "@/test/gmb-test-utils";

describe("PostThumbnail — image_url present", () => {
  it("renders the image with accessible alt text", () => {
    render(<PostThumbnail post={makePost({ image_status: "SUCCEEDED", image_url: "https://cdn.example/thumb.jpg", title: "Autumn menu" })} />);
    const img = screen.getByRole("img", { name: /autumn menu/i });
    expect(img).toHaveAttribute("src", "https://cdn.example/thumb.jpg");
  });

  it("falls back to the placeholder, not a broken image, when the URL fails to load", () => {
    render(<PostThumbnail post={makePost({ image_status: "SUCCEEDED", image_url: "https://cdn.example/broken.jpg" })} />);
    const img = screen.getByRole("img");
    fireEvent.error(img);
    expect(screen.queryByRole("img", { name: /broken/i })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: /no thumbnail/i })).toBeInTheDocument();
    // No stray <img> element survives in the DOM once it has failed.
    expect(document.querySelector("img")).not.toBeInTheDocument();
  });

  it("never crashes and never fabricates a URL when image_url is null even if image_status says SUCCEEDED (a state the real backend won't send, but the component must still not fabricate)", () => {
    render(<PostThumbnail post={makePost({ image_status: "SUCCEEDED", image_url: null })} />);
    expect(document.querySelector("img")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: /no thumbnail/i })).toBeInTheDocument();
  });
});

describe("PostThumbnail — no image_url", () => {
  it("PENDING renders a distinct 'generating' placeholder, not the generic no-image one", () => {
    render(<PostThumbnail post={makePost({ image_status: "PENDING", image_url: null })} />);
    expect(screen.getByRole("img", { name: /generating/i })).toBeInTheDocument();
  });

  it.each(["SKIPPED", "FAILED", "EXPIRED", null] as const)("%s renders the plain no-thumbnail placeholder, never a broken <img>", (status) => {
    render(<PostThumbnail post={makePost({ image_status: status, image_url: null })} />);
    expect(document.querySelector("img")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: /no thumbnail/i })).toBeInTheDocument();
  });
});
