"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ImageIcon, ImagePlus, Loader2, RefreshCw, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ActiveLocationGate } from "@/components/gmb/active-location-gate";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { Pagination } from "@/components/gmb/pagination";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import {
  GMB_PHOTOS_PAGE_SIZE,
  useDeletePhoto,
  useDeletePhotoFromGoogle,
  useLocationPhotos,
  usePhotoBatch,
  usePhotoPreview,
  useRetryPhoto,
  useSyncPhotos,
  useUploadPhotos,
} from "@/hooks/gmb/useGmbPhotos";
import { locationTitle } from "@/lib/gmbLocation";
import { qk } from "@/lib/queryKeys";
import {
  PHOTO_ACCEPT_ATTR,
  PHOTO_CATEGORY_LABELS,
  PHOTO_MAX_FILES,
  formatBytes,
  isPhotoAuthFailure,
  isPhotosDisabled,
  photoCategoryLabel,
  photoErrorMessage,
  photoErrorReason,
  photoFailureGuidance,
  photoFileIssues,
  photoSelectionProblem,
  photoStatusLabel,
  photoStatusTone,
  type PhotoTone,
} from "@/lib/gmbPhotos";
import {
  GMB_PHOTO_CATEGORIES,
  type GmbAccount,
  type GmbLocation,
  type GmbLocationPhoto,
  type GmbPhotoBatch,
  type GmbPhotoSyncResult,
} from "@/types/gmb";

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 sm:w-56";

const TONE_CLASS: Record<PhotoTone, string> = {
  pending: "bg-secondary text-foreground",
  success: "bg-success/15 text-emerald-800 dark:text-success",
  warning: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  error: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

/**
 * GMB-PHOTOS-1: the Photos section — photos for the ACTIVE location's Google Business Profile gallery. Upload
 * stores each file privately in Sendlo and queues it; Sendlo's photo worker sends it to Google afterwards, and each
 * card shows the worker's real state. This is separate from the location's logo (used on Sendlo's post images),
 * which lives on the location page and is never sent to Google from here.
 */
export function PhotosPanel({
  account,
  activeLocation,
  onReconnect,
}: {
  account: GmbAccount;
  activeLocation: ActiveGmbLocationState;
  onReconnect: () => void;
}) {
  if (!account.connected) {
    return (
      <GmbEmptyState
        icon={Unplug}
        title="This Google account is disconnected"
        message="Reconnect it to add photos to Google."
        action={
          <Button size="sm" onClick={onReconnect}>
            Reconnect Google account
          </Button>
        }
      />
    );
  }
  return (
    <ActiveLocationGate
      state={activeLocation}
      empty={
        <GmbEmptyState
          icon={ImageIcon}
          title="No locations yet"
          message="Discover and enable a location first — then you can add photos to its Google profile."
        />
      }
    >
      {(location) => <LocationPhotos key={location.id} location={location} onReconnect={onReconnect} />}
    </ActiveLocationGate>
  );
}

function LocationPhotos({ location, onReconnect }: { location: GmbLocation; onReconnect: () => void }) {
  const { page, buildHref } = useGmbParams();
  const query = useLocationPhotos(location.id, page);
  const sync = useSyncPhotos(location.id);
  const [lastBatch, setLastBatch] = useState<GmbPhotoBatch | null>(null);
  // Uploads, retries, Google deletes and syncs answer FEATURE_DISABLED while the deployment has photos off. Once
  // seen, the upload form stops offering an action the backend will refuse; listing still works.
  const [disabled, setDisabled] = useState(false);
  const noteDisabled = (error: unknown) => {
    if (isPhotosDisabled(error)) setDisabled(true);
  };
  const title = locationTitle(location);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h2 className="break-words text-[15px] font-semibold tracking-tight">{title}</h2>
          <LocationBadges location={location} />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={sync.isPending || disabled}
          onClick={() => sync.mutate(undefined, { onError: noteDisabled })}
        >
          {sync.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
          Check Google
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        Photos added here go to this location&apos;s photo gallery on Google. Sendlo sends each one after you upload
        it and shows where it is. Your logo for Sendlo&apos;s post images is separate and is managed on the location
        page.
      </p>

      {sync.isSuccess && <SyncResult result={sync.data} />}
      {sync.isError && <PhotoError error={sync.error} onReconnect={onReconnect} />}

      {disabled ? (
        <p role="status" className="rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm">
          Adding photos to Google from Sendlo isn&apos;t switched on yet. Photos you already added are listed below.
        </p>
      ) : !location.enabled ? (
        <p role="status" className="rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm">
          Enable this location on the Locations tab before adding photos to its Google profile.
        </p>
      ) : (
        <UploadForm
          location={location}
          onUploaded={setLastBatch}
          onError={noteDisabled}
          onReconnect={onReconnect}
        />
      )}

      {lastBatch && lastBatch.location_id === location.id && (
        <BatchSummary key={lastBatch.batch_id} locationId={location.id} batch={lastBatch} onDismiss={() => setLastBatch(null)} />
      )}

      <section aria-labelledby={`photos-${location.id}`} className="space-y-3">
        <h3 id={`photos-${location.id}`} className="text-sm font-semibold">
          Photos added with Sendlo
        </h3>
        {query.isPending && <GmbLoading rows={2} label="Loading photos" />}
        {query.isError && <GmbErrorState error={query.error} onRetry={() => query.refetch()} />}
        {query.data && query.data.items.length === 0 &&
          (page > 1 ? (
            <GmbEmptyState
              icon={ImageIcon}
              title="No photos on this page"
              message="There's nothing on this page any more."
              action={
                <Link href={buildHref({ page: 1 })} className="text-sm underline">
                  Back to the first page
                </Link>
              }
            />
          ) : (
            <GmbEmptyState
              icon={ImageIcon}
              title="No photos added yet"
              message="Photos you upload for this location appear here with their Google status."
            />
          ))}
        {query.data && query.data.items.length > 0 && (
          <>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Photos">
              {query.data.items.map((photo) => (
                <PhotoCard
                  key={photo.id}
                  locationId={location.id}
                  photo={photo}
                  disabled={disabled}
                  onError={noteDisabled}
                  onReconnect={onReconnect}
                />
              ))}
            </ul>
            <Pagination
              label="Photos pagination"
              noun="photos"
              page={query.data.meta.page}
              pageSize={query.data.meta.page_size || GMB_PHOTOS_PAGE_SIZE}
              total={query.data.meta.total}
              hrefForPage={(p) => buildHref({ page: p })}
              fetching={query.isFetching}
            />
          </>
        )}
      </section>
    </div>
  );
}

function UploadForm({
  location,
  onUploaded,
  onError,
  onReconnect,
}: {
  location: GmbLocation;
  onUploaded: (batch: GmbPhotoBatch) => void;
  onError: (error: unknown) => void;
  onReconnect: () => void;
}) {
  const upload = useUploadPhotos(location.id);
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<string>("ADDITIONAL");
  // One key per selection: resending the same selection (after a lost answer) replays the original batch instead
  // of storing the photos twice. A new selection or category gets a new key.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const ids = useId();

  const issues = photoFileIssues(files);
  const problem = photoSelectionProblem(files);
  const canSend = files.length > 0 && issues.length === 0 && !problem && !upload.isPending;

  const choose = (list: FileList | null) => {
    setFiles(list ? Array.from(list) : []);
    setIdempotencyKey(crypto.randomUUID());
    upload.reset();
  };

  const clear = () => {
    setFiles([]);
    setIdempotencyKey(crypto.randomUUID());
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <section aria-labelledby={`${ids}-title`} className="space-y-3 rounded-xl border border-border p-4">
      <h3 id={`${ids}-title`} className="text-sm font-semibold">
        Add photos to {locationTitle(location)}
      </h3>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <label htmlFor={`${ids}-category`} className="block text-xs font-medium">
            Category on Google
          </label>
          <select
            id={`${ids}-category`}
            className={SELECT_CLASS}
            value={category}
            disabled={upload.isPending}
            onChange={(e) => {
              setCategory(e.target.value);
              setIdempotencyKey(crypto.randomUUID());
            }}
          >
            {GMB_PHOTO_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {PHOTO_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={`${ids}-files`} className="block text-xs font-medium">
            Photos (JPEG, PNG or WEBP — up to {PHOTO_MAX_FILES} at a time)
          </label>
          <input
            ref={inputRef}
            id={`${ids}-files`}
            type="file"
            multiple
            accept={PHOTO_ACCEPT_ATTR}
            disabled={upload.isPending}
            onChange={(e) => choose(e.target.files)}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-secondary file:px-2.5 file:py-1 file:text-xs"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Google needs photos at least 250 px on the shorter side. Sendlo removes location and camera details from each
        photo before storing it.
      </p>

      {files.length > 0 && (
        <ul aria-label="Selected photos" className="space-y-0.5 text-xs">
          {files.map((f, i) => {
            const issue = issues.find((x) => x.name === f.name);
            return (
              <li key={`${f.name}-${i}`} className={issue ? "text-destructive" : "text-muted-foreground"}>
                {f.name} · {formatBytes(f.size)}
                {issue && ` — ${issue.message}`}
              </li>
            );
          })}
        </ul>
      )}
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={!canSend}
          onClick={() =>
            upload.mutate(
              { files, category, idempotencyKey },
              {
                onSuccess: (batch) => {
                  onUploaded(batch);
                  clear();
                },
                onError,
              },
            )
          }
        >
          {upload.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-3.5" aria-hidden="true" />}
          {upload.isPending ? "Uploading to Sendlo…" : files.length > 1 ? `Upload ${files.length} photos` : "Upload photo"}
        </Button>
        {files.length > 0 && !upload.isPending && (
          <Button size="sm" variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </div>
      {upload.isError && <PhotoError error={upload.error} onReconnect={onReconnect} />}
    </section>
  );
}

function BatchSummary({ locationId, batch, onDismiss }: { locationId: string; batch: GmbPhotoBatch; onDismiss: () => void }) {
  const query = usePhotoBatch(locationId, batch);
  const current = query.data ?? batch;
  const p = current.progress;
  const waiting = p.queued + p.uploading;
  return (
    <section aria-label="Latest upload" className="space-y-2 rounded-xl border border-border bg-muted/30 p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">
          {/* `replayed` belongs to the upload answer itself; the polled batch read never sets it. */}
          {batch.replayed ? "This upload was already received — showing its original result." : "Upload received."}{" "}
          {p.accepted} of {current.file_count} {current.file_count === 1 ? "photo" : "photos"} accepted
          {p.rejected > 0 && `, ${p.rejected} couldn't be used`}.
        </p>
        <Button variant="ghost" size="xs" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
      {p.accepted > 0 && (
        <p role="status" className="text-xs text-muted-foreground">
          {p.done
            ? `Finished: ${p.published} on Google${p.failed ? `, ${p.failed} not added` : ""}${p.unknown ? `, ${p.unknown} to check on Google` : ""}${p.removed ? `, ${p.removed} removed` : ""}.`
            : `${p.published} on Google, ${waiting} waiting to send${p.failed ? `, ${p.failed} not added` : ""}. Sendlo sends them in the background — you can leave this page.`}
        </p>
      )}
      {current.rejected.length > 0 && (
        <ul aria-label="Photos that couldn't be used" className="list-disc space-y-0.5 pl-5 text-xs text-destructive">
          {current.rejected.map((r) => (
            <li key={r.index}>
              {r.filename ?? `Photo ${r.index + 1}`}: {r.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type PendingConfirm = null | "retry-unknown" | "delete-google" | "delete-local";

function PhotoCard({
  locationId,
  photo,
  disabled,
  onError,
  onReconnect,
}: {
  locationId: string;
  photo: GmbLocationPhoto;
  disabled: boolean;
  onError: (error: unknown) => void;
  onReconnect: () => void;
}) {
  const preview = usePhotoPreview(locationId, photo);
  const retry = useRetryPhoto(locationId);
  const removeGoogle = useDeletePhotoFromGoogle(locationId);
  const removeLocal = useDeletePhoto(locationId);
  const [confirm, setConfirm] = useState<PendingConfirm>(null);
  const busy = retry.isPending || removeGoogle.isPending || removeLocal.isPending;
  const error = retry.error ?? removeGoogle.error ?? removeLocal.error;
  const label = photo.filename ?? "Photo";
  const tone = photoStatusTone(photo.status);
  const guidance = photoFailureGuidance(photo);
  const close = () => setConfirm(null);

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex aspect-[4/3] items-center justify-center bg-muted">
        {preview.objectUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- an object URL from an authenticated blob
          <img src={preview.objectUrl} alt={label} className="size-full object-cover" />
        ) : (
          <span className="px-3 text-center text-xs text-muted-foreground">
            {photo.has_local_copy ? (preview.isError ? "Preview unavailable" : "Loading preview…") : "Sendlo's copy has been deleted (kept 30 days)"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className={TONE_CLASS[tone]}>
            {(photo.status === "QUEUED" || photo.status === "UPLOADING") && (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            )}
            {photoStatusLabel(photo)}
          </Badge>
          <Badge variant="outline">{photoCategoryLabel(photo.category)}</Badge>
        </div>
        <p className="truncate text-xs font-medium" title={label}>
          {label}
        </p>
        <p className="text-xs text-muted-foreground">
          {photo.width} × {photo.height} · {formatBytes(photo.size_bytes)}
          {photo.published_at && ` · on Google since ${new Date(photo.published_at).toLocaleDateString()}`}
        </p>
        {photo.status === "FAILED" && photo.failure_message && (
          <p className="text-xs text-destructive">{photo.failure_message}</p>
        )}
        {guidance && <p className="text-xs text-muted-foreground">{guidance}</p>}
        {photo.status === "UNKNOWN" && (
          <p className="text-xs text-muted-foreground">
            The request to Google timed out after it was sent, so Google may already have added this photo. Check your
            Business Profile before retrying — retrying could add it twice.
          </p>
        )}
        {photo.status === "PUBLISHED" && !photo.can_delete_from_google && (
          <p className="text-xs text-muted-foreground">To remove it from Google now, use Google Business Profile.</p>
        )}

        <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {photo.can_retry && photo.status === "FAILED" && (
            <Button
              size="xs"
              disabled={busy || disabled}
              onClick={() => retry.mutate({ photo, acceptDuplicateRisk: false }, { onError })}
            >
              Retry
            </Button>
          )}
          {photo.can_retry && photo.status === "UNKNOWN" && (
            <Button size="xs" variant="outline" disabled={busy || disabled} onClick={() => setConfirm("retry-unknown")}>
              Retry anyway…
            </Button>
          )}
          {photo.can_delete_from_google && (
            <Button size="xs" variant="outline" disabled={busy || disabled} onClick={() => setConfirm("delete-google")}>
              Remove from Google…
            </Button>
          )}
          {photo.status !== "UPLOADING" && (
            <Button size="xs" variant="ghost" disabled={busy} onClick={() => setConfirm("delete-local")}>
              {photo.may_be_on_google ? "Remove from Sendlo only…" : "Delete…"}
            </Button>
          )}
        </div>
        {error && <PhotoError error={error} onReconnect={onReconnect} />}
      </div>

      <ConfirmDialog
        open={confirm === "retry-unknown"}
        onOpenChange={(o) => !retry.isPending && !o && close()}
        title="Retry even though Google may have this photo?"
        description="Check this location's photos on Google first. If the photo is already there, retrying adds a second copy, and Sendlo can't undo that."
        confirmLabel="It's not on Google — retry"
        loading={retry.isPending}
        onConfirm={() => retry.mutate({ photo, acceptDuplicateRisk: true }, { onError, onSettled: close })}
      />
      <ConfirmDialog
        open={confirm === "delete-google"}
        onOpenChange={(o) => !removeGoogle.isPending && !o && close()}
        title="Remove this photo from Google?"
        description="The photo is deleted from this location's Google profile. Sendlo keeps its own record and copy."
        confirmLabel="Remove from Google"
        destructive
        loading={removeGoogle.isPending}
        onConfirm={() => removeGoogle.mutate(photo, { onError, onSettled: close })}
      />
      <ConfirmDialog
        open={confirm === "delete-local"}
        onOpenChange={(o) => !removeLocal.isPending && !o && close()}
        title={photo.may_be_on_google ? "Remove this photo from Sendlo only?" : "Delete this photo from Sendlo?"}
        description={
          photo.may_be_on_google
            ? "This deletes Sendlo's record and copy only. The photo stays on Google, and Sendlo can no longer remove it from Google for you — you'd have to do that in Google Business Profile."
            : "This deletes Sendlo's record and copy of the photo. Nothing on Google changes."
        }
        confirmLabel={photo.may_be_on_google ? "Remove from Sendlo only" : "Delete"}
        destructive
        loading={removeLocal.isPending}
        onConfirm={() =>
          removeLocal.mutate({ photo, keepOnGoogle: photo.may_be_on_google }, { onError, onSettled: close })
        }
      />
    </li>
  );
}

function SyncResult({ result }: { result: GmbPhotoSyncResult }) {
  return (
    <p role="status" className="rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm">
      Checked {result.checked} {result.checked === 1 ? "photo" : "photos"} on Google: {result.still_on_google} still
      there, {result.removed} no longer there
      {result.not_checked > 0 && `, ${result.not_checked} added too recently to check`}.
    </p>
  );
}

function PhotoError({ error, onReconnect }: { error: unknown; onReconnect: () => void }) {
  const authFailed = isPhotoAuthFailure(error);
  const reconnect = authFailed || photoErrorReason(error) === "ACCOUNT_DISCONNECTED";
  const qc = useQueryClient();
  useEffect(() => {
    // A dead Google grant disconnects the account on the backend: refresh it so the workspace shows "reconnect".
    if (authFailed) void qc.invalidateQueries({ queryKey: qk.gmbAccounts });
  }, [authFailed, qc]);
  return (
    <div role="alert" className="space-y-1 text-xs text-destructive">
      <p>{photoErrorMessage(error)}</p>
      {reconnect && (
        <Button size="xs" onClick={onReconnect}>
          <Unplug className="size-3" aria-hidden="true" /> Reconnect Google
        </Button>
      )}
    </div>
  );
}
