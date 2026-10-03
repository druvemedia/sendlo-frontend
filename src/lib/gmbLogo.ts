import type { GmbLogoProcessingStatus } from "@/types/gmb";

/**
 * GMB-12G-4: owner-facing copy for the backend's logo processing status (`GmbBusinessContext.
 * logo_processing_status`). Never render the raw value. `tone` lets the UI pair the text with an icon, so the
 * meaning never depends on colour alone. A `null` status with a logo set means a logo uploaded before
 * processing existed; it is prepared automatically for the next post image.
 */
export interface LogoStatusCopy {
  text: string;
  tone: "ok" | "info" | "warning";
}

const STATUS_COPY: Record<GmbLogoProcessingStatus, LogoStatusCopy> = {
  TRANSPARENT_ORIGINAL: { text: "Transparent logo ready for posts.", tone: "ok" },
  BACKGROUND_REMOVED: { text: "Background removed automatically.", tone: "ok" },
  BACKGROUND_KEPT: { text: "Background kept — upload a transparent PNG for best results.", tone: "info" },
  FAILED: {
    text: "Logo processing needs attention. Posts can still be generated without the logo.",
    tone: "warning",
  },
};

const PENDING_COPY: LogoStatusCopy = {
  text: "Your logo will be prepared automatically for your next post image.",
  tone: "info",
};

export function logoStatusCopy(status: string | null | undefined): LogoStatusCopy {
  if (status && status in STATUS_COPY) return STATUS_COPY[status as GmbLogoProcessingStatus];
  return PENDING_COPY;
}
