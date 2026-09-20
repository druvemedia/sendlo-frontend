import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { qk } from "@/lib/queryKeys";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb/callback",
  useSearchParams: () => new URLSearchParams(search),
}));

import GmbCallbackPage from "@/app/gmb/callback/page";

const assign = vi.fn();

/** Records every request the page makes so tests can assert what it did NOT call. */
function trackRequests() {
  const seen: string[] = [];
  server.events.on("request:start", ({ request }) => {
    seen.push(`${request.method} ${new URL(request.url).pathname}`);
  });
  return seen;
}

beforeEach(() => {
  replace.mockClear();
  assign.mockClear();
  search = "";
  vi.stubGlobal("location", { ...window.location, assign });
  setAuthenticated();
});
afterEach(() => {
  server.events.removeAllListeners();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("GMB OAuth callback page — connected", () => {
  it("shows success, then redirects to /dashboard after a short delay, without any network call", async () => {
    vi.useFakeTimers();
    search = "gmb=connected";
    const seen = trackRequests();
    renderWithClient(<GmbCallbackPage />);
    expect(screen.getByRole("heading", { name: /google account connected/i })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(replace).toHaveBeenCalledWith("/dashboard");
    expect(seen).toEqual([]);
  });

  it("invalidates qk.gmbAccounts", async () => {
    search = "gmb=connected";
    const { client } = renderWithClient(<></>);
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderWithClient(<GmbCallbackPage />, client);
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: qk.gmbAccounts }));
  });
});

describe("GMB OAuth callback page — failure reasons", () => {
  const cases: Array<[string, RegExp]> = [
    ["denied", /cancelled the google connection/i],
    ["oauth_error", /unexpected error/i],
    ["invalid_state", /expired or was already used/i],
    ["gmb_already_connected", /already connected to another sendlo account/i],
    ["token_exchange_failed", /couldn't be reached to finish connecting/i],
  ];

  it.each(cases)("maps reason=%s to its human-readable copy", async (reason, copy) => {
    search = `gmb=failed&reason=${reason}`;
    renderWithClient(<GmbCallbackPage />);
    expect(await screen.findByText(copy)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /connection failed/i })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(["something_new", "constructor", "__proto__", "toString", ""])(
    "an unknown reason (%j) gets safe fallback copy and is never rendered raw",
    async (reason) => {
      search = `gmb=failed&reason=${encodeURIComponent(reason)}`;
      renderWithClient(<GmbCallbackPage />);
      expect(await screen.findByText(/we couldn't complete the connection/i)).toBeInTheDocument();
      if (reason) expect(screen.queryByText(reason)).not.toBeInTheDocument();
    },
  );

  it("failed with no reason at all falls back", async () => {
    search = "gmb=failed";
    renderWithClient(<GmbCallbackPage />);
    expect(await screen.findByText(/we couldn't complete the connection/i)).toBeInTheDocument();
  });

  it("a missing / unrecognised gmb flag is treated as a failure, never as success", async () => {
    search = "gmb=maybe";
    renderWithClient(<GmbCallbackPage />);
    expect(await screen.findByRole("heading", { name: /connection failed/i })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("GMB OAuth callback page — security / no backend interpretation", () => {
  it("makes no request at all on load (never GETs /gmb/oauth/callback), success or failure", async () => {
    const seen = trackRequests();
    let hitCallback = false;
    server.use(
      http.get(`${GMB_BASE}/gmb/oauth/callback`, () => {
        hitCallback = true;
        return HttpResponse.json(envelope(null));
      }),
    );

    search = "gmb=connected";
    const first = renderWithClient(<GmbCallbackPage />);
    first.unmount();
    search = "gmb=failed&reason=denied";
    renderWithClient(<GmbCallbackPage />);
    await screen.findByRole("heading", { name: /connection failed/i });

    expect(hitCallback).toBe(false);
    expect(seen).toEqual([]);
  });

  it("does not read or render an OAuth code or token even if one is present in the URL", async () => {
    search = "gmb=failed&reason=denied&code=SECRET_CODE&access_token=SECRET_TOKEN&state=SECRET_STATE";
    const { container } = renderWithClient(<GmbCallbackPage />);
    await screen.findByRole("heading", { name: /connection failed/i });
    for (const secret of ["SECRET_CODE", "SECRET_TOKEN", "SECRET_STATE"]) {
      expect(container.innerHTML).not.toContain(secret);
    }
  });
});

describe("GMB OAuth callback page — Try again", () => {
  it("restarts the flow via POST /gmb/oauth/connect and navigates to the returned authorization_url", async () => {
    search = "gmb=failed&reason=invalid_state";
    const seen = trackRequests();
    let body: unknown;
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=new" }));
      }),
    );
    renderWithClient(<GmbCallbackPage />);

    await userEvent.click(await screen.findByRole("button", { name: /try connecting again/i }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=new"));
    expect(body).toEqual({ platform: "web" });
    expect(seen).toEqual(["POST /api/v1/gmb/oauth/connect"]);
  });

  it("shows a safe error if starting the flow fails, and does not navigate", async () => {
    search = "gmb=failed&reason=denied";
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, () =>
        HttpResponse.json(
          { success: false, message: "Too many requests", data: null, errors: [{ code: "RATE_LIMITED", message: "x" }], metadata: null },
          { status: 429 },
        ),
      ),
    );
    renderWithClient(<GmbCallbackPage />);
    await userEvent.click(await screen.findByRole("button", { name: /try connecting again/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    expect(assign).not.toHaveBeenCalled();
  });
});
