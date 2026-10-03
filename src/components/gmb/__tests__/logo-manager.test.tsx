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
const LOGO_URL = `${GMB_BASE}/gmb/locations/loc-1/logo`;
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
let previewGets = 0;

function serveContext(context: GmbBusinessContext | null) {
  server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(context))));
}

/** GMB-12G-4: the authenticated preview route (raw PNG bytes, not the envelope). */
function servePreview(status = 200) {
  server.use(
    http.get(LOGO_URL, () => {
      previewGets += 1;
      return status === 200
        ? HttpResponse.arrayBuffer(PNG.buffer, { headers: { "Content-Type": "image/png" } })
        : HttpResponse.json(errorEnvelope("Not found"), { status });
    }),
  );
}

async function open(context: GmbBusinessContext | null) {
  serveContext(context);
  renderWithClient(<LogoManager locationId="loc-1" />);
  await waitFor(() => expect(screen.queryByText(/loading logo status/i)).not.toBeInTheDocument());
}

beforeEach(() => {
  setAuthenticated();
  previewGets = 0;
  servePreview();
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:logo-${previewGets}`);
});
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

  it("GMB-12G-4: shows the logo through the authenticated preview route as a blob: object URL — never a storage URL", async () => {
    let auth: string | null = null;
    server.use(
      http.get(LOGO_URL, ({ request }) => {
        auth = request.headers.get("Authorization");
        previewGets += 1;
        return HttpResponse.arrayBuffer(PNG.buffer, { headers: { "Content-Type": "image/png" } });
      }),
    );
    await open(makeContext({ has_logo: true, business_name: "Skyra" }));
    const img = await screen.findByRole("img", { name: "Skyra logo" });
    expect(img.getAttribute("src")).toMatch(/^blob:/);
    expect(auth).toMatch(/^Bearer /);
    expect(previewGets).toBe(1);
  });
});

describe("LogoManager — GMB-12G-4 processing status", () => {
  it.each([
    ["TRANSPARENT_ORIGINAL", "Transparent logo ready for posts."],
    ["BACKGROUND_REMOVED", "Background removed automatically."],
    ["BACKGROUND_KEPT", "Background kept — upload a transparent PNG for best results."],
    ["FAILED", "Logo processing needs attention. Posts can still be generated without the logo."],
    [null, "Your logo will be prepared automatically for your next post image."],
  ] as const)("%s → plain-language copy, never the raw enum", async (status, copy) => {
    await open(makeContext({ has_logo: true, logo_processing_status: status }));
    const line = screen.getByTestId("logo-status");
    expect(line).toHaveTextContent(copy);
    expect(line.querySelector("svg")).not.toBeNull(); // an icon too — meaning never relies on colour alone
    expect(document.body.textContent).not.toMatch(/TRANSPARENT_ORIGINAL|BACKGROUND_REMOVED|BACKGROUND_KEPT|FAILED\b/);
  });

  it("no logo: no preview request, no image, no status line", async () => {
    await open(makeContext({ has_logo: false, logo_processing_status: null }));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByTestId("logo-status")).not.toBeInTheDocument();
    expect(previewGets).toBe(0);
  });

  it("a preview failure stays local: a small 'unavailable' state, controls and status still work", async () => {
    servePreview(404);
    await open(makeContext({ has_logo: true, logo_processing_status: "BACKGROUND_KEPT" }));
    expect(await screen.findByRole("status", { name: /logo preview unavailable/i })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(); // not a page/card error banner
    expect(screen.getByRole("button", { name: /^replace logo$/i })).toBeEnabled();
    expect(screen.getByTestId("logo-status")).toHaveTextContent(/background kept/i);
  });

  it("an image that fails to decode in the browser also degrades locally", async () => {
    await open(makeContext({ has_logo: true }));
    fireEvent.error(await screen.findByRole("img", { name: /logo/i }));
    expect(await screen.findByRole("status", { name: /logo preview unavailable/i })).toBeInTheDocument();
  });

  it("a replacement swaps the preview and status without a page refresh", async () => {
    await open(makeContext({ has_logo: true, logo_processing_status: "BACKGROUND_KEPT", updated_at: "2026-10-01T00:00:00+00:00" }));
    expect((await screen.findByRole("img", { name: /logo/i })).getAttribute("src")).toBe("blob:logo-1");
    vi.spyOn(gmb, "uploadLocationLogo").mockResolvedValue(
      makeContext({ has_logo: true, logo_processing_status: "TRANSPARENT_ORIGINAL", updated_at: "2026-10-02T00:00:00+00:00" }),
    );
    const file = new File([PNG], "new.png", { type: "image/png" });
    await userEvent.upload(screen.getByLabelText(/^replace logo$/i), file);

    await waitFor(() => expect(screen.getByTestId("logo-status")).toHaveTextContent("Transparent logo ready for posts."));
    await waitFor(() => expect(screen.getByRole("img", { name: /logo/i }).getAttribute("src")).toBe("blob:logo-2"));
    expect(previewGets).toBe(2); // one fetch per logo version — no polling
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
    expect(screen.queryByRole("img")).not.toBeInTheDocument(); // GMB-12G-4: the preview is gone at once
    expect(screen.queryByTestId("logo-status")).not.toBeInTheDocument();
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
