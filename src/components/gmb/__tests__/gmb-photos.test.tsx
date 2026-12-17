import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAccount,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { gmb } from "@/api/gmb";
import { ApiError } from "@/services/error";
import { qk } from "@/lib/queryKeys";
import { photoFailureGuidance, photoFileIssues, photoSelectionProblem, photoStatusLabel } from "@/lib/gmbPhotos";
import type { GmbLocationPhoto, GmbPhotoBatch } from "@/types/gmb";

/* GMB-PHOTOS-1: the Photos section. Real worker state only (no fake progress), confirmation before anything that
 * touches Google or can duplicate a photo, one request per click, and photos always scoped to the active location.
 *
 * Uploads spy on `gmb.uploadPhotos` (a real multipart body through msw/node under jsdom never resolves — the same
 * documented environment gap as logo-manager.test.tsx); every other call goes over MSW for real. */

let search = "account=acc-1&section=photos&location=loc-1";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn((u: string) => { search = new URL(u, "http://x").search.slice(1); }), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

function photo(over: Partial<GmbLocationPhoto> = {}): GmbLocationPhoto {
  return {
    id: "ph-1", location_id: "loc-1", batch_id: "b-1", batch_index: 0, category: "INTERIOR", status: "PUBLISHED",
    filename: "front.jpg", width: 3072, height: 2304, size_bytes: 812_345, created_at: "2026-12-01T10:00:00+00:00",
    published_at: "2026-12-01T10:05:00+00:00", removed_at: null, removal_source: null, failure_reason: null,
    failure_message: null, failure_retryable: null, attempt_count: 1, next_attempt_at: null, has_local_copy: false,
    can_retry: false, can_delete_from_google: true, may_be_on_google: true,
    ...over,
  };
}

function batch(over: Partial<GmbPhotoBatch> = {}): GmbPhotoBatch {
  return {
    batch_id: "b-9", location_id: "loc-1", category: "INTERIOR", file_count: 2, created_at: "2026-12-14T10:00:00+00:00",
    replayed: false,
    accepted: [photo({ id: "ph-9", status: "QUEUED", published_at: null, can_delete_from_google: false, may_be_on_google: false })],
    rejected: [{ index: 1, filename: "logo.svg", reason: "markup_not_image", message: "The file is not a valid image" }],
    progress: { queued: 1, uploading: 0, published: 0, failed: 0, unknown: 0, removed: 0, accepted: 1, rejected: 1, done: false },
    ...over,
  };
}

const LOC2 = makeLocation({ id: "loc-2", display_name: "Acme Bakery", enabled: true });
let photosByLocation: Record<string, GmbLocationPhoto[]> = {};
const listed: string[] = [];
const calls: Array<{ method: string; path: string; search: string; body: unknown }> = [];

function serve(locations = [makeLocation({ enabled: true })]) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope(locations))),
    http.get(`${GMB_BASE}/gmb/locations/:loc/photos`, ({ params }) => {
      const loc = String(params.loc);
      listed.push(loc);
      const items = photosByLocation[loc] ?? [];
      return HttpResponse.json({ ...envelope(items), metadata: { request_id: "r", page: 1, page_size: 20, total: items.length } });
    }),
    http.get(`${GMB_BASE}/gmb/locations/:loc/photo-batches/:id`, () => HttpResponse.json(envelope(batch()))),
    // Previews aren't under test here (jsdom has no object URLs): a photo with a local copy shows "Preview unavailable".
    http.get(`${GMB_BASE}/gmb/locations/:loc/photos/:id/image`, () =>
      HttpResponse.json(errorEnvelope("Not found"), { status: 404 })),
  );
}

function record(method: string, respond: () => Response) {
  return async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const body = await request.json().catch(() => null);
    calls.push({ method, path: url.pathname, search: url.search, body });
    return respond();
  };
}

async function cards(): Promise<HTMLElement[]> {
  return within(await screen.findByRole("list", { name: "Photos" })).findAllByRole("listitem");
}

function chooseFiles(files: File[]) {
  const input = screen.getByLabelText(/^Photos \(JPEG, PNG or WEBP/);
  fireEvent.change(input, { target: { files } });
}

function jpeg(name: string, size = 200_000): File {
  const f = new File(["x"], name, { type: "image/jpeg" });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

beforeEach(() => {
  search = "account=acc-1&section=photos&location=loc-1";
  photosByLocation = {};
  listed.length = 0;
  calls.length = 0;
  setAuthenticated();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("photo helpers", () => {
  it("pre-checks only what the server would certainly refuse", () => {
    const gif = new File(["x"], "a.gif", { type: "image/gif" });
    expect(photoFileIssues([gif])[0].message).toMatch(/Unsupported format/);
    expect(photoFileIssues([jpeg("big.jpg", 16 * 1024 * 1024)])[0].message).toMatch(/Larger than 15 MB/);
    expect(photoFileIssues([jpeg("ok.jpg")])).toEqual([]);
    expect(photoSelectionProblem(Array.from({ length: 11 }, (_, i) => jpeg(`p${i}.jpg`)))).toMatch(/up to 10/);
    expect(photoSelectionProblem([jpeg("a.jpg", 12 * 1024 * 1024), jpeg("b.jpg", 12 * 1024 * 1024)])).toMatch(/smaller groups/);
  });

  it("never says a photo is on Google before it is published", () => {
    expect(photoStatusLabel({ status: "QUEUED", removal_source: null })).toBe("Saved in Sendlo — waiting to send to Google");
    expect(photoStatusLabel({ status: "UPLOADING", removal_source: null })).toBe("Sending to Google…");
    expect(photoStatusLabel({ status: "UNKNOWN", removal_source: null })).toBe("Google may have this photo");
    expect(photoStatusLabel({ status: "REMOVED", removal_source: "SYNC" })).toBe("No longer on Google");
  });

  it("tells a temporary storage failure apart from a photo that has to be uploaded again (P1)", () => {
    const g = (over: Partial<GmbLocationPhoto>) => photoFailureGuidance(photo({ published_at: null, ...over }));
    expect(g({ status: "FAILED", failure_reason: "STORAGE_UNAVAILABLE", can_retry: true }))
      .toMatch(/temporary storage problem.*Retry in a few minutes/);
    for (const reason of ["LOCAL_COPY_MISSING", "LOCAL_COPY_UNUSABLE", "OWNERSHIP_CHANGED"]) {
      expect(g({ status: "FAILED", failure_reason: reason, can_retry: false })).toBe("This upload can't be retried. Upload the photo again to add it.");
    }
    // Retryable on paper but Sendlo's copy has expired: `can_retry` (the backend's answer) decides.
    expect(g({ status: "FAILED", failure_reason: "STORAGE_UNAVAILABLE", can_retry: false })).toMatch(/Upload the photo again/);
    expect(g({ status: "FAILED", failure_reason: "GOOGLE_UNAVAILABLE", can_retry: true })).toBeNull();
    expect(g({ status: "FAILED", failure_reason: "GOOGLE_REJECTED", can_retry: false })).toBeNull();
    expect(g({ status: "QUEUED", failure_reason: "STORAGE_UNAVAILABLE" })).toMatch(/try again automatically/);
    expect(g({ status: "QUEUED", failure_reason: null })).toBeNull();
    expect(g({ status: "UNKNOWN", failure_reason: "CREATE_OUTCOME_UNKNOWN", can_retry: true })).toBeNull();
  });

  it("keys are scoped by location, so one location's invalidation never touches another's", () => {
    const a = qk.gmbPhotos("loc-1", 1, 20);
    const b = qk.gmbPhotos("loc-2", 1, 20);
    expect(a).not.toEqual(b);
    const prefix = qk.gmbPhotosAll("loc-1");
    expect(prefix.every((part, i) => a[i] === part)).toBe(true);
    expect(prefix.every((part, i) => b[i] === part)).toBe(false);
  });
});

describe("Photos section (GMB-PHOTOS-1)", () => {
  it("lists the active location's photos with their real Google status", async () => {
    photosByLocation["loc-1"] = [
      photo({ id: "a", filename: "queued.jpg", status: "QUEUED", published_at: null, can_delete_from_google: false, may_be_on_google: false }),
      photo({ id: "b", filename: "live.jpg" }),
      photo({ id: "c", filename: "bad.jpg", status: "FAILED", published_at: null, failure_reason: "GOOGLE_REJECTED",
              failure_message: "Google rejected this photo", failure_retryable: false, can_delete_from_google: false, may_be_on_google: false }),
    ];
    serve();
    renderWithClient(<GmbWorkspace />);
    const [queued, live, bad] = await cards();
    expect(queued).toHaveTextContent("Saved in Sendlo — waiting to send to Google");
    expect(live).toHaveTextContent("On Google");
    expect(bad).toHaveTextContent("Not added to Google");
    expect(bad).toHaveTextContent("Google rejected this photo");
    // A permanent failure offers no retry.
    expect(within(bad).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Add photos to Acme Coffee/ })).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    serve();
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No photos added yet")).toBeInTheDocument();
  });

  it("only ever requests and shows the active location's photos", async () => {
    search = "account=acc-1&section=photos&location=loc-2";
    photosByLocation["loc-1"] = [photo({ id: "a", filename: "coffee.jpg" })];
    photosByLocation["loc-2"] = [photo({ id: "b", location_id: "loc-2", filename: "bread.jpg" })];
    serve([makeLocation({ enabled: true }), LOC2]);
    renderWithClient(<GmbWorkspace />);
    const [only] = await cards();
    expect(only).toHaveTextContent("bread.jpg");
    expect(screen.queryByText("coffee.jpg")).not.toBeInTheDocument();
    expect(listed).toEqual(["loc-2"]);
    expect(screen.getByRole("heading", { name: /Add photos to Acme Bakery/ })).toBeInTheDocument();
  });

  it("blocks unsupported and oversized files before sending anything", async () => {
    serve();
    const upload = vi.spyOn(gmb, "uploadPhotos");
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("No photos added yet");
    chooseFiles([new File(["x"], "anim.gif", { type: "image/gif" }), jpeg("huge.jpg", 16 * 1024 * 1024)]);
    const selected = screen.getByRole("list", { name: "Selected photos" });
    expect(selected).toHaveTextContent("anim.gif · 1 B — Unsupported format — use JPEG, PNG or WEBP.");
    expect(selected).toHaveTextContent("huge.jpg · 16 MB — Larger than 15 MB.");
    expect(screen.getByRole("button", { name: "Upload 2 photos" })).toBeDisabled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("uploads once per click, to the active location, and reports accepted and rejected files", async () => {
    serve();
    let resolve!: (b: GmbPhotoBatch) => void;
    const upload = vi.spyOn(gmb, "uploadPhotos").mockImplementation(() => new Promise((r) => { resolve = r; }));
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("No photos added yet");
    await userEvent.selectOptions(screen.getByLabelText("Category on Google"), "INTERIOR");
    chooseFiles([jpeg("front.jpg"), new File(["<svg/>"], "logo.svg", { type: "image/webp" })]);
    const button = screen.getByRole("button", { name: "Upload 2 photos" });
    await userEvent.click(button);
    expect(await screen.findByRole("button", { name: "Uploading to Sendlo…" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Uploading to Sendlo…" }));
    expect(upload).toHaveBeenCalledTimes(1);
    const [locationId, files, category, key] = upload.mock.calls[0];
    expect(locationId).toBe("loc-1");
    expect(files.map((f) => f.name)).toEqual(["front.jpg", "logo.svg"]);
    expect(category).toBe("INTERIOR");
    expect(key).toMatch(/^[0-9a-f-]{36}$/);

    resolve(batch());
    const summary = await screen.findByRole("region", { name: "Latest upload" });
    expect(summary).toHaveTextContent("1 of 2 photos accepted, 1 couldn't be used");
    expect(summary).toHaveTextContent("logo.svg: The file is not a valid image");
    expect(summary).toHaveTextContent("0 on Google, 1 waiting to send");
    expect(summary).not.toHaveTextContent("Finished");
  });

  it("follows the batch with the backend's own progress until it is done", async () => {
    serve();
    server.use(http.get(`${GMB_BASE}/gmb/locations/loc-1/photo-batches/b-9`, () => HttpResponse.json(envelope(batch({
      accepted: [photo({ id: "ph-9" })],
      progress: { queued: 0, uploading: 0, published: 1, failed: 0, unknown: 0, removed: 0, accepted: 1, rejected: 1, done: true },
    })))));
    vi.spyOn(gmb, "uploadPhotos").mockResolvedValue(batch());
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("No photos added yet");
    chooseFiles([jpeg("front.jpg")]);
    await userEvent.click(screen.getByRole("button", { name: "Upload photo" }));
    const summary = await screen.findByRole("region", { name: "Latest upload" });
    await waitFor(() => expect(summary).toHaveTextContent("Finished: 1 on Google."));
  });

  it("re-sends a failed upload with the same Idempotency-Key, so a lost answer can't store the photos twice", async () => {
    serve();
    const upload = vi.spyOn(gmb, "uploadPhotos")
      .mockRejectedValueOnce(new ApiError(0, "Network request failed", [], null))
      .mockResolvedValueOnce(batch({ replayed: true }));
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("No photos added yet");
    chooseFiles([jpeg("front.jpg")]);
    await userEvent.click(screen.getByRole("button", { name: "Upload photo" }));
    expect(await screen.findByText(/Check the list below before trying again/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Upload photo" }));
    await screen.findByRole("region", { name: "Latest upload" });
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1][3]).toBe(upload.mock.calls[0][3]);
    expect(screen.getByRole("region", { name: "Latest upload" })).toHaveTextContent("already received");
  });

  it("explains when uploads are switched off and stops offering them", async () => {
    serve();
    vi.spyOn(gmb, "uploadPhotos").mockRejectedValue(
      new ApiError(409, "Business photo upload is not enabled", [{ code: "CONFLICT", message: "x", reason: "FEATURE_DISABLED" }], null),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("No photos added yet");
    chooseFiles([jpeg("front.jpg")]);
    await userEvent.click(screen.getByRole("button", { name: "Upload photo" }));
    expect(await screen.findByText(/isn't switched on yet. Photos you already added are listed below/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Upload photo" })).not.toBeInTheDocument();
  });

  it("asks to enable a location before offering uploads", async () => {
    serve([makeLocation({ enabled: false })]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/Enable this location on the Locations tab/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Photos \(JPEG/)).not.toBeInTheDocument();
  });

  it("retries a retryable failure directly", async () => {
    photosByLocation["loc-1"] = [photo({ status: "FAILED", published_at: null, failure_reason: "GOOGLE_UNAVAILABLE",
      failure_message: "Google could not be reached; retry later", failure_retryable: true, can_retry: true,
      can_delete_from_google: false, may_be_on_google: false, has_local_copy: false })];
    serve();
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1/retry`,
      record("POST", () => HttpResponse.json(envelope(photo({ status: "QUEUED" }))))));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    await userEvent.click(within(card).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ accept_duplicate_risk: false });
  });

  it("a temporary storage failure says so and offers Retry; a missing copy offers only a new upload (P1)", async () => {
    const failed = { status: "FAILED" as const, published_at: null, can_delete_from_google: false, may_be_on_google: false };
    photosByLocation["loc-1"] = [
      photo({ ...failed, id: "ph-1", filename: "storage.jpg", failure_reason: "STORAGE_UNAVAILABLE",
        failure_message: "The stored photo could not be read right now; retry later", failure_retryable: true,
        can_retry: true, has_local_copy: true }),
      photo({ ...failed, id: "ph-2", filename: "missing.jpg", failure_reason: "LOCAL_COPY_MISSING",
        failure_message: "The stored photo is missing; upload it again", failure_retryable: false, can_retry: false }),
      photo({ id: "ph-3", filename: "waiting.jpg", status: "QUEUED", published_at: null, failure_reason: "STORAGE_UNAVAILABLE",
        failure_message: "The stored photo could not be read right now; retry later", failure_retryable: true,
        can_retry: false, can_delete_from_google: false, may_be_on_google: false, has_local_copy: true }),
    ];
    serve();
    renderWithClient(<GmbWorkspace />);
    const [storage, missing, waiting] = await cards();
    expect(storage).toHaveTextContent("The stored photo could not be read right now; retry later");
    expect(storage).toHaveTextContent("This was a temporary storage problem, not a problem with your photo.");
    expect(within(storage).getByRole("button", { name: "Retry" })).toBeEnabled();

    expect(missing).toHaveTextContent("The stored photo is missing; upload it again");
    expect(missing).toHaveTextContent("This upload can't be retried. Upload the photo again to add it.");
    expect(within(missing).queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();

    expect(waiting).toHaveTextContent("Saved in Sendlo — waiting to send to Google");
    expect(waiting).toHaveTextContent("Sendlo will try again automatically.");
    expect(waiting).not.toHaveTextContent("retry later");
    expect(within(waiting).queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("uploads a photo again even when an earlier copy failed — the server, not the browser, decides duplicates", async () => {
    photosByLocation["loc-1"] = [photo({ status: "FAILED", published_at: null, filename: "front.jpg",
      failure_reason: "LOCAL_COPY_MISSING", failure_message: "The stored photo is missing; upload it again",
      failure_retryable: false, can_retry: false, can_delete_from_google: false, may_be_on_google: false })];
    serve();
    const upload = vi.spyOn(gmb, "uploadPhotos").mockResolvedValue(batch({ file_count: 1, rejected: [],
      progress: { queued: 1, uploading: 0, published: 0, failed: 0, unknown: 0, removed: 0, accepted: 1, rejected: 0, done: false } }));
    renderWithClient(<GmbWorkspace />);
    await cards();
    chooseFiles([jpeg("front.jpg")]);
    await userEvent.click(screen.getByRole("button", { name: "Upload photo" }));
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls[0][1].map((f) => f.name)).toEqual(["front.jpg"]);
  });

  it("explains a refused retry (photo uploaded again since, or added by a previous owner) without retrying again", async () => {
    photosByLocation["loc-1"] = [photo({ status: "FAILED", published_at: null, failure_reason: "STORAGE_UNAVAILABLE",
      failure_message: "The stored photo could not be read right now; retry later", failure_retryable: true,
      can_retry: true, can_delete_from_google: false, may_be_on_google: false, has_local_copy: true })];
    serve();
    let answer = { reason: "DUPLICATE", message: "This photo was already uploaded for this location" };
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1/retry`, record("POST", () =>
      HttpResponse.json(errorEnvelope(answer.message, [{ code: "CONFLICT", message: answer.message, reason: answer.reason }]), { status: 409 }))));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    await userEvent.click(within(card).getByRole("button", { name: "Retry" }));
    expect(await within(card).findByText(/has been uploaded again for this location since it failed/)).toBeInTheDocument();
    expect(calls).toHaveLength(1);

    answer = { reason: "OWNERSHIP_CHANGED", message: "This photo was added by a previous owner; upload it again" };
    await userEvent.click(within(card).getByRole("button", { name: "Retry" }));
    expect(await within(card).findByText(/added by a previous owner of this Google account.*Upload it again/)).toBeInTheDocument();
    expect(calls).toHaveLength(2);
  });

  it("retries an UNKNOWN photo only after the owner accepts the duplicate risk", async () => {
    photosByLocation["loc-1"] = [photo({ status: "UNKNOWN", published_at: null, can_retry: true, can_delete_from_google: false,
      may_be_on_google: true, failure_reason: "CREATE_OUTCOME_UNKNOWN" })];
    serve();
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1/retry`,
      record("POST", () => HttpResponse.json(envelope(photo({ status: "QUEUED" }))))));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    expect(card).toHaveTextContent("Google may have this photo");
    expect(within(card).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "Retry anyway…" }));
    expect(calls).toHaveLength(0);
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("adds a second copy");
    await userEvent.click(within(dialog).getByRole("button", { name: "It's not on Google — retry" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ accept_duplicate_risk: true });
  });

  it("removes a published photo from Google only after confirmation", async () => {
    photosByLocation["loc-1"] = [photo()];
    serve();
    server.use(http.delete(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1/google`,
      record("DELETE", () => HttpResponse.json(envelope(photo({ status: "REMOVED", removal_source: "OWNER" }))))));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    await userEvent.click(within(card).getByRole("button", { name: "Remove from Google…" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove from Google" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/api/v1/gmb/locations/loc-1/photos/ph-1/google", body: { confirm: true } });
  });

  it("removing a live photo from Sendlo only says it stays on Google and sends keep_on_google", async () => {
    photosByLocation["loc-1"] = [photo()];
    serve();
    server.use(http.delete(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1`,
      record("DELETE", () => HttpResponse.json(envelope({ private_copy_deleted: true })))));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    await userEvent.click(within(card).getByRole("button", { name: "Remove from Sendlo only…" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("The photo stays on Google");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove from Sendlo only" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].search).toBe("?keep_on_google=true");
  });

  it("deleting a photo that never reached Google sends no keep_on_google", async () => {
    photosByLocation["loc-1"] = [photo({ status: "FAILED", published_at: null, can_delete_from_google: false, may_be_on_google: false })];
    serve();
    server.use(http.delete(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1`,
      record("DELETE", () => HttpResponse.json(envelope({ private_copy_deleted: true })))));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    await userEvent.click(within(card).getByRole("button", { name: "Delete…" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].search).toBe("");
  });

  it("checks Google and reports what it found", async () => {
    serve();
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/photos/sync`, record("POST", () => HttpResponse.json(envelope(
      { checked: 3, still_on_google: 2, removed: 1, not_checked: 1, google_media_total: 9 })))));
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("No photos added yet");
    await userEvent.click(screen.getByRole("button", { name: "Check Google" }));
    expect(await screen.findByText(/Checked 3 photos on Google: 2 still there, 1 no longer there, 1 added too recently/)).toBeInTheDocument();
  });

  it("asks to reconnect when Google rejects the account's authorization", async () => {
    photosByLocation["loc-1"] = [photo()];
    serve();
    server.use(http.delete(`${GMB_BASE}/gmb/locations/loc-1/photos/ph-1/google`, () =>
      HttpResponse.json(errorEnvelope("Google rejected", [{ code: "GOOGLE_AUTH_FAILED", message: "x", reason: "GOOGLE_AUTH_FAILED" }]), { status: 409 })));
    renderWithClient(<GmbWorkspace />);
    const [card] = await cards();
    await userEvent.click(within(card).getByRole("button", { name: "Remove from Google…" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove from Google" }));
    expect(await within(card).findByText(/Reconnect Google, then try again/)).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Reconnect Google" })).toBeInTheDocument();
  });
});
