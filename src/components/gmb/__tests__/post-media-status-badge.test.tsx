import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { GoogleMediaStatusBadge, ImageStatusBadge } from "@/components/gmb/post-media-status-badge";
import { googleMediaStatusLabel, imageStatusLabel } from "@/lib/gmbPostMedia";
import type { GmbGoogleMediaStatus, GmbPostImageStatus } from "@/types/gmb";

const ALL_IMAGE_STATUSES: GmbPostImageStatus[] = ["SKIPPED", "PENDING", "SUCCEEDED", "FAILED", "EXPIRED"];
const ALL_GOOGLE_MEDIA_STATUSES: GmbGoogleMediaStatus[] = [
  "ATTACHED",
  "UNCONFIRMED",
  "TEXT_ONLY_NO_IMAGE",
  "TEXT_ONLY_OBJECT_MISSING",
  "TEXT_ONLY_INELIGIBLE",
  "TEXT_ONLY_MEDIA_REJECTED",
];

describe("ImageStatusBadge", () => {
  it("renders null (nothing) for a null status — no image was ever considered", () => {
    const { container } = render(<ImageStatusBadge status={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(ALL_IMAGE_STATUSES)("renders the exact mapped label for every exact backend value: %s", (status) => {
    render(<ImageStatusBadge status={status} />);
    expect(screen.getByText(imageStatusLabel(status))).toBeInTheDocument();
  });

  it("SUCCEEDED is distinguishable from FAILED (different visual treatment)", () => {
    const { container: ok } = render(<ImageStatusBadge status="SUCCEEDED" />);
    const { container: fail } = render(<ImageStatusBadge status="FAILED" />);
    expect(ok.querySelector("[data-slot=badge]")?.className).not.toBe(fail.querySelector("[data-slot=badge]")?.className);
  });
});

describe("GoogleMediaStatusBadge", () => {
  it("renders null (nothing) when no publish outcome has been recorded yet", () => {
    const { container } = render(<GoogleMediaStatusBadge status={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(ALL_GOOGLE_MEDIA_STATUSES)("renders the exact mapped label for every exact backend value: %s", (status) => {
    render(<GoogleMediaStatusBadge status={status} />);
    expect(screen.getByText(googleMediaStatusLabel(status))).toBeInTheDocument();
  });

  it("ATTACHED is visually distinct from every TEXT_ONLY_* value (never styled as a failure)", () => {
    const { container: attached } = render(<GoogleMediaStatusBadge status="ATTACHED" />);
    const { container: textOnly } = render(<GoogleMediaStatusBadge status="TEXT_ONLY_MEDIA_REJECTED" />);
    const attachedClass = attached.querySelector("[data-slot=badge]")?.className ?? "";
    const textOnlyClass = textOnly.querySelector("[data-slot=badge]")?.className ?? "";
    // "success" styling only on a real attach; neither ever gets the FAILED-only destructive treatment.
    expect(attachedClass).toContain("success");
    expect(textOnlyClass).not.toContain("success");
    expect(attachedClass).not.toContain("border-destructive/40");
    expect(textOnlyClass).not.toContain("border-destructive/40");
    expect(attachedClass).not.toBe(textOnlyClass);
  });

  it("an unrecognised value still renders its raw text rather than being dropped (contract-drift safety)", () => {
    render(<GoogleMediaStatusBadge status={"SOME_FUTURE_VALUE" as unknown as GmbGoogleMediaStatus} />);
    expect(screen.getByText("SOME_FUTURE_VALUE")).toBeInTheDocument();
  });
});
