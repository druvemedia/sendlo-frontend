"use client";

import { useRef, useState } from "react";
import { Building2, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ErrorBanner } from "@/components/shared/error-banner";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { useGmbContext } from "@/hooks/gmb/useGmbContext";
import { useDeleteLogo, useUploadLogo } from "@/hooks/gmb/useGmbLogo";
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
 * GMB-10D.2: the owner logo. Backend truth this component never contradicts: there is no logo URL
 * anywhere in the contract (`has_logo` is the only visible state; the raw logo sits in a private bucket,
 * used server-side only to watermark generated thumbnails) — so this NEVER renders a "current logo"
 * image, only a generic configured/not-configured indicator. Reads/writes go through `useGmbContext`/
 * `useGmbLogo` only; no direct `fetch` here.
 */
export function LogoManager({ locationId }: { locationId: string }) {
  const query = useGmbContext(locationId);

  if (query.isPending) return <GmbLoading rows={1} label="Loading logo status" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  return <LogoManagerInner locationId={locationId} hasLogo={query.data?.has_logo ?? false} />;
}

function LogoManagerInner({ locationId, hasLogo }: { locationId: string; hasLogo: boolean }) {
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
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground"
          aria-hidden="true"
        >
          <Building2 className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{hasLogo ? "Logo configured" : "No logo set"}</p>
          <p className="text-xs text-muted-foreground">
            {hasLogo
              ? "Used to watermark generated post thumbnails. Sendlo doesn't display your logo image directly."
              : "Add a logo to watermark generated post thumbnails."}
          </p>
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
