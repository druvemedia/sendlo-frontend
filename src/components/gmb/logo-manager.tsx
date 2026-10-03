"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, ImageOff, Info, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ErrorBanner } from "@/components/shared/error-banner";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { useGmbContext } from "@/hooks/gmb/useGmbContext";
import { useDeleteLogo, useGmbLogoPreview, useUploadLogo } from "@/hooks/gmb/useGmbLogo";
import { logoStatusCopy } from "@/lib/gmbLogo";
import type { GmbBusinessContext } from "@/types/gmb";
import { gmbErrorMessage } from "@/lib/gmbErrors";

const ACCEPT = "image/jpeg,image/png,image/webp";
// Matches gmb-service's GMB_LOGO_UPLOAD_MAX_BYTES default (`app/core/config.py`) — the server
// re-validates regardless (format, dimensions, complexity); this only saves the owner a round trip on
// the one check that's cheap and safe to approximate client-side. Never treated as authoritative.
const MAX_BYTES = 5 * 1024 * 1024;

function validateFile(file: File): string | null {
  if (file.size > MAX_BYTES) return "That image is too large — max 5MB.";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return "Use a JPEG, PNG, or WEBP image.";
  }
  return null;
}

/**
 * GMB-10D.2 / GMB-12G-4: the owner logo. There is still no logo URL anywhere in the contract (the logo sits
 * in a private bucket): the preview is fetched as a blob through the authenticated owner-only route
 * (`useGmbLogoPreview`) and shown via an object URL, alongside the plain-language processing status
 * (`logoStatusCopy`). A preview failure stays local to this card. Reads/writes go through `useGmbContext`/
 * `useGmbLogo` only; no direct `fetch` here.
 */
export function LogoManager({ locationId }: { locationId: string }) {
  const query = useGmbContext(locationId);

  if (query.isPending) return <GmbLoading rows={1} label="Loading logo status" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  return <LogoManagerInner locationId={locationId} context={query.data ?? null} />;
}

const STATUS_ICON = { ok: CheckCircle2, info: Info, warning: AlertTriangle } as const;
// A neutral checkerboard behind the preview, so white/light and transparent logos stay visible.
const CHECKERBOARD = {
  backgroundColor: "#cbd5e1",
  backgroundImage: "repeating-conic-gradient(#94a3b8 0% 25%, transparent 0% 50%)",
  backgroundSize: "12px 12px",
} as const;

function LogoPreview({ locationId, context }: { locationId: string; context: GmbBusinessContext }) {
  const preview = useGmbLogoPreview(locationId, context.updated_at, true);
  const [broken, setBroken] = useState<string | null>(null);
  const alt = `${context.business_name?.trim() || "Business"} logo`;
  const failed = preview.isError || (preview.objectUrl !== null && broken === preview.objectUrl);
  return (
    <span
      className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border"
      style={CHECKERBOARD}
    >
      {failed ? (
        <span role="status" aria-label="Logo preview unavailable" className="flex flex-col items-center text-[10px] text-muted-foreground">
          <ImageOff className="size-4" aria-hidden="true" />
          No preview
        </span>
      ) : preview.objectUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private blob: object URL, not an optimisable asset
        <img
          src={preview.objectUrl}
          alt={alt}
          className="max-h-full max-w-full object-contain p-1"
          onError={() => setBroken(preview.objectUrl)}
        />
      ) : (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading logo preview" />
      )}
    </span>
  );
}

function LogoManagerInner({ locationId, context }: { locationId: string; context: GmbBusinessContext | null }) {
  const hasLogo = context?.has_logo ?? false;
  const upload = useUploadLogo(locationId);
  const remove = useDeleteLogo(locationId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const busy = upload.isPending || remove.isPending;

  function openPicker() {
    setFileError(null);
    upload.reset();
    inputRef.current?.click();
  }

  function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // always reset, so choosing the exact same file again still fires onChange
    if (!file || busy) return; // `busy` guard: no duplicate submission while one upload is in flight
    const problem = validateFile(file);
    if (problem) {
      setFileError(problem);
      return;
    }
    setFileError(null);
    upload.mutate(file);
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        id="gmb-logo-file"
        accept={ACCEPT}
        aria-label={hasLogo ? "Replace logo" : "Upload logo"}
        className="sr-only"
        onChange={onFileChosen}
        disabled={busy}
      />

      <div className="flex flex-wrap items-center gap-3">
        {hasLogo && context ? (
          <LogoPreview locationId={locationId} context={context} />
        ) : (
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground"
            aria-hidden="true"
          >
            <Building2 className="size-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{hasLogo ? "Logo configured" : "No logo set"}</p>
          <p className="text-xs text-muted-foreground">
            {hasLogo
              ? "Added to your generated post images."
              : "Add a logo to watermark generated post thumbnails."}
          </p>
          {hasLogo && <LogoStatus status={context?.logo_processing_status} />}
        </div>
      </div>

      {fileError && <ErrorBanner message={fileError} />}
      {upload.isError && <ErrorBanner message={gmbErrorMessage(upload.error)} />}
      {remove.isError && <ErrorBanner message={gmbErrorMessage(remove.error)} />}
      {upload.isSuccess && (
        <p role="status" className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-xs text-success">
          Logo saved.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={hasLogo ? "outline" : "default"} size="sm" disabled={busy} onClick={openPicker}>
          {upload.isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Uploading…
            </>
          ) : (
            <>
              <Upload className="size-3.5" aria-hidden="true" /> {hasLogo ? "Replace logo" : "Upload logo"}
            </>
          )}
        </Button>
        {hasLogo && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmDeleteOpen(true)}>
            <Trash2 className="size-3.5" aria-hidden="true" /> Remove
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setConfirmDeleteOpen(false);
        }}
        title="Remove this location's logo?"
        description="Post thumbnails generated after this will no longer be watermarked with it. This can't be undone — you can always upload a new one."
        destructive
        confirmLabel={remove.isPending ? "Removing…" : "Remove logo"}
        loading={remove.isPending}
        onConfirm={() => {
          remove.mutate(undefined, { onSettled: () => setConfirmDeleteOpen(false) });
        }}
      />
    </div>
  );
}

function LogoStatus({ status }: { status: string | null | undefined }) {
  const copy = logoStatusCopy(status);
  const Icon = STATUS_ICON[copy.tone];
  const colour = copy.tone === "warning" ? "text-warning" : copy.tone === "ok" ? "text-success" : "text-muted-foreground";
  return (
    <p className={`mt-1 flex items-start gap-1.5 text-xs ${colour}`} data-testid="logo-status">
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>{copy.text}</span>
    </p>
  );
}
