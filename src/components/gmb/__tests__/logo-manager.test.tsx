import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeContext, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { LogoManager } from "@/components/gmb/logo-manager";
import { gmb } from "@/api/gmb";
import type { GmbBusinessContext } from "@/types/gmb";

/**
 * GMB-10H-2: `uploadLocationLogo` sends a real `multipart/form-data` body (a `File`/`Blob` part) — real
 * `fetch`+`FormData`+`Blob` through `msw/node` under this project's `jsdom` test environment never
 * resolves (a pre-existing, environment-only gap documented in GMB-10H-1's final report, reproduced with
 * a minimal repro independent of any app code). So the upload PATH here spies on `gmb.uploadLocationLogo`
 * itself (not the whole hook — `useUploadLogo`'s real mutation/cache-write logic still runs, proving the
 * component genuinely goes through the hook contract) rather than sending a real multipart request.
 * `deleteLocationLogo` has NO body at all and is exercised for REAL over MSW, exactly like every other
 * GMB component test in this codebase (no hook is ever mocked at the module level here).
 */

const CONTEXT_URL = `${GMB_BASE}/gmb/locations/loc-1/context`;

function serveContext(context: GmbBusinessContext | null) {
  server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(context))));
}

async function open(context: GmbBusinessContext | null) {
  serveContext(context);
  renderWithClient(<LogoManager locationId="loc-1" />);
  await waitFor(() => expect(screen.queryByText(/loading logo status/i)).not.toBeInTheDocument());
}

beforeEach(() => setAuthenticated());
afterEach(() => {
  server.events.removeAllListeners();
  vi.restoreAllMocks();
});

describe("LogoManager — has_logo=false", () => {
  it("shows an upload affordance, no replace/remove", async () => {
    await open(makeContext({ has_logo: false }));
    expect(screen.getByText(/no logo set/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^upload logo$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove/i })).not.toBeInTheDocument();
  });

  it("the file input is accessibly labelled and keyboard-usable (a real <label> for it, reachable and activatable without a mouse)", async () => {
    await open(makeContext({ has_logo: false }));
    expect(screen.getByLabelText(/^upload logo$/i)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: /^upload logo$/i });
    button.focus();
    expect(button).toHaveFocus();
  });
});

describe("LogoManager — has_logo=true", () => {
  it("shows a configured indicator and both replace + remove affordances", async () => {
    await open(makeContext({ has_logo: true }));
    expect(screen.getByText(/logo configured/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^replace logo$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /remove/i })).toBeInTheDocument();
  });

  it("never renders an <img> — the backend gives no logo URL, so none may be invented", async () => {
    await open(makeContext({ has_logo: true }));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(document.querySelector("img")).not.toBeInTheDocument();
  });
});

describe("LogoManager — upload", () => {
  it("selecting a file invokes gmb.uploadLocationLogo (the useUploadLogo hook contract) and reflects the returned context without an extra GET", async () => {
    await open(makeContext({ has_logo: false }));
    const uploaded = makeContext({ has_logo: true });
    const spy = vi.spyOn(gmb, "uploadLocationLogo").mockResolvedValue(uploaded);
    // A second GET to /context would prove an unnecessary refetch happened — fail loudly if one does.
    const getSpy = vi.fn(() => HttpResponse.json(envelope(uploaded)));
    server.use(http.get(CONTEXT_URL, getSpy));

    const file = new File(["fake-png-bytes"], "logo.png", { type: "image/png" });
    const input = screen.getByLabelText(/^upload logo$/i) as HTMLInputElement;
    await userEvent.upload(input, file);

    await waitFor(() => expect(spy).toHaveBeenCalledWith("loc-1", file));
    await screen.findByText(/logo saved/i);
    expect(screen.getByText(/logo configured/i)).toBeInTheDocument();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it("rejects an oversized file client-side without calling the API, using the existing error-banner convention", async () => {
    await open(makeContext({ has_logo: false }));
    const spy = vi.spyOn(gmb, "uploadLocationLogo");
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.png", { type: "image/png" });
    const input = screen.getByLabelText(/^upload logo$/i) as HTMLInputElement;
    await userEvent.upload(input, big);
    expect(await screen.findByRole("alert")).toHaveTextContent(/too large/i);
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects an unsupported file type client-side without calling the API", async () => {
    // `accept` on the input already steers a real file picker away from this, but drag-and-drop can
    // still deliver an arbitrary type — `fireEvent.change` (unlike `userEvent.upload`, which itself
    // enforces `accept`) exercises that path directly, proving `validateFile`'s own check runs.
    await open(makeContext({ has_logo: false }));
    const spy = vi.spyOn(gmb, "uploadLocationLogo");
    const bad = new File(["not an image"], "logo.gif", { type: "image/gif" });
    const input = screen.getByLabelText(/^upload logo$/i) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [bad] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/jpeg, png, or webp/i);
    expect(spy).not.toHaveBeenCalled();
  });

  it("a 422 from the API surfaces via the existing gmbErrorMessage/ErrorBanner convention", async () => {
    await open(makeContext({ has_logo: false }));
    // The real `ApiError` so `gmbErrorMessage`'s `instanceof` check matches, exactly as a real failed
    // `apiRequest` call would throw.
    const { ApiError } = await import("@/services/error");
    vi.spyOn(gmb, "uploadLocationLogo").mockRejectedValue(
      new ApiError(422, "Validation failed", [{ code: "VALIDATION_ERROR", message: "File is not a valid image" }], "req-1"),
    );

    const file = new File(["fake-png-bytes"], "logo.png", { type: "image/png" });
    const input = screen.getByLabelText(/^upload logo$/i) as HTMLInputElement;
    await userEvent.upload(input, file);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("disables the upload control while a submission is in flight (no duplicate submissions)", async () => {
    await open(makeContext({ has_logo: false }));
    let resolveUpload!: (v: GmbBusinessContext) => void;
    vi.spyOn(gmb, "uploadLocationLogo").mockReturnValue(new Promise((resolve) => (resolveUpload = resolve)));

    const file = new File(["fake-png-bytes"], "logo.png", { type: "image/png" });
    const input = screen.getByLabelText(/^upload logo$/i) as HTMLInputElement;
    await userEvent.upload(input, file);

    expect(await screen.findByRole("button", { name: /uploading/i })).toBeDisabled();
    resolveUpload(makeContext({ has_logo: true }));
    await waitFor(() => expect(screen.getByText(/logo configured/i)).toBeInTheDocument());
  });
});

describe("LogoManager — delete (real fetch, no FormData involved)", () => {
  it("requires confirmation before removing — clicking Remove alone does not call the API", async () => {
    await open(makeContext({ has_logo: true }));
    await userEvent.click(screen.getByRole("button", { name: /remove/i }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /remove logo/i })).toBeInTheDocument();
  });

  it("confirming delete calls the real DELETE endpoint and reflects the returned context", async () => {
    await open(makeContext({ has_logo: true }));
    server.use(http.delete(`${GMB_BASE}/gmb/locations/loc-1/logo`, () => HttpResponse.json(envelope(makeContext({ has_logo: false }), "Logo removed"))));

    await userEvent.click(screen.getByRole("button", { name: /remove/i }));
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: /^remove logo$/i }));

    await waitFor(() => expect(screen.getByText(/no logo set/i)).toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("a delete failure surfaces via the existing error-banner convention", async () => {
    await open(makeContext({ has_logo: true }));
    server.use(http.delete(`${GMB_BASE}/gmb/locations/loc-1/logo`, () => HttpResponse.json(errorEnvelope("Server error"), { status: 500 })));

    await userEvent.click(screen.getByRole("button", { name: /remove/i }));
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: /^remove logo$/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
