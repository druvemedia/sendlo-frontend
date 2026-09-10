"use client";

import { useState } from "react";
import { Download, Link2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/shared/status-pill";
import { ReviewErrorState } from "@/components/reviews/review-states";
import { useCampaignQr } from "@/hooks/review/useReviewCampaigns";
import type { CampaignResponse, QrFormat } from "@/types/review";

/**
 * O-05 — QR & Link. The QR endpoint returns a RAW image body; it is fetched as
 * a blob (`responseType: "blob"`) → `URL.createObjectURL` (an `<img src>` can't
 * carry the JWT header). Offers PNG + SVG download, a "copy public link", and a
 * print stylesheet for a table-tent.
 */
export function QrPanel({ campaign }: { campaign: CampaignResponse }) {
  const png = useCampaignQr(campaign.id, "png", campaign.is_active);
  const [copied, setCopied] = useState(false);

  async function download(format: QrFormat) {
    // Reuse the PNG query's blob; fetch SVG on demand.
    const blob = format === "png" ? png.data : await import("@/api/review").then((m) => m.review.getCampaignQr(campaign.id, "svg"));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `review-qr-${campaign.name.replace(/\s+/g, "-").toLowerCase()}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(campaign.public_review_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard unavailable — the URL is shown in full below anyway */
    }
  }

  if (!campaign.is_active) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-6 text-center">
        <p className="text-sm font-semibold">This campaign is paused</p>
        <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
          Activate the campaign to generate its QR code and public link. While it&rsquo;s paused,
          customers who scan an old code see a &ldquo;no longer active&rdquo; page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="qr-print flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-6">
        {png.isPending ? (
          <Skeleton className="size-48 rounded-xl" />
        ) : png.isError ? (
          <ReviewErrorState error={png.error} onRetry={() => png.refetch()} />
        ) : png.objectUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={png.objectUrl}
            alt={`QR code linking to the review page for ${campaign.name}`}
            width={192}
            height={192}
            className="size-48 rounded-xl border border-border bg-white p-2"
          />
        ) : null}
        <p className="text-center text-sm font-medium">Scan to leave a review</p>
        <p className="break-all text-center text-[11px] text-muted-foreground">{campaign.public_review_url}</p>
      </div>

      <div className="flex flex-wrap gap-2 print:hidden">
        <Button size="sm" variant="outline" onClick={() => download("png")} disabled={!png.data}>
          <Download className="size-3.5" aria-hidden="true" /> PNG
        </Button>
        <Button size="sm" variant="outline" onClick={() => download("svg")}>
          <Download className="size-3.5" aria-hidden="true" /> SVG
        </Button>
        <Button size="sm" variant="outline" onClick={copyLink}>
          <Link2 className="size-3.5" aria-hidden="true" /> {copied ? "Copied" : "Copy public link"}
        </Button>
        <Button size="sm" variant="outline" onClick={() => window.print()}>
          <Printer className="size-3.5" aria-hidden="true" /> Print
        </Button>
        <span aria-live="polite" className="sr-only">
          {copied ? "Public link copied to clipboard" : ""}
        </span>
      </div>

      <div className="flex flex-wrap gap-2 print:hidden">
        <StatusPill icon={<span aria-hidden="true">🔗</span>}>
          {campaign.effective_google_review_url
            ? "Google review destination set"
            : "No Google destination — customers get a paste-only flow"}
        </StatusPill>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .qr-print, .qr-print * { visibility: visible !important; }
          .qr-print { position: absolute; inset: 0; margin: auto; width: 4in; border: none; }
        }
      `}</style>
    </div>
  );
}
