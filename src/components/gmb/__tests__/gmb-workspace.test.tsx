import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { focusManager } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAccount,
  makeExpiredLocation,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import type { GmbAccount, GmbLocation } from "@/types/gmb";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const assign = vi.fn();

function mockAccounts(accounts: GmbAccount[]) {
  server.use(http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope(accounts))));
}

/** Serves the discovery list; `counter.calls` is how many live-discovery GETs were made. */
function mockLocations(locations: GmbLocation[] | (() => GmbLocation[]), accountId = "acc-1") {
  const counter = { calls: 0 };
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts/${accountId}/locations`, () => {
      counter.calls++;
      return HttpResponse.json(envelope(typeof locations === "function" ? locations() : locations));
    }),
  );
  return counter;
}

function rateLimited() {
  return HttpResponse.json(errorEnvelope("Too many requests. Limit is 10 per 60s.", [{ code: "RATE_LIMITED", message: "x" }]), {
    status: 429,
  });
}

beforeEach(() => {
  replace.mockReset();
  assign.mockClear();
  search = "account=acc-1";
  vi.stubGlobal("location", { ...window.location, assign });
  setAuthenticated();
  // The location detail also loads its settings (Checkpoint 3). These tests are about accounts and
  // discovery, so serve neutral defaults; the settings forms have their own test files.
  server.use(
    http.get(`${GMB_BASE}/gmb/locations/:locationId/context`, () => HttpResponse.json(envelope(null))),
    http.get(`${GMB_BASE}/gmb/locations/:locationId/automation`, ({ params }) =>
      HttpResponse.json(
        envelope({
          gmb_location_id: params.locationId,
          status: "AUTOMATION_ENABLED",
          auto_reply_min_rating: 3,
          auto_reply_max_rating: 5,
        }),
      ),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("GmbWorkspace — accounts: loading / error / empty", () => {
  it("shows a retryable error when accounts fail to load, and only refetches when the user asks", async () => {
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
          : HttpResponse.json(envelope([makeAccount()]));
      }),
    );
    mockLocations([]);
    renderWithClient(<GmbWorkspace />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/server had a problem/i);
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("Google Business workspace")).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it("no connected account → connect empty state; Connect Google POSTs /gmb/oauth/connect and navigates to authorization_url", async () => {
    mockAccounts([]);
    let body: unknown;
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=s" }));
      }),
    );
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("Connect your Google Business Profile")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /connect google/i }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=s"));
    expect(body).toEqual({ platform: "web" });
  });

  it("a failed connect start shows a safe message and does not navigate", async () => {
    mockAccounts([]);
    server.use(http.post(`${GMB_BASE}/gmb/oauth/connect`, () => rateLimited()));
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: /connect google/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("GmbWorkspace — connected account + locations", () => {
  it("shows the account and lists discovered locations, canonicalising ?account=", async () => {
    search = "";
    mockAccounts([makeAccount()]);
    mockLocations([makeLocation(), makeLocation({ id: "loc-2", display_name: "Acme Bakery", enabled: true })]);
    renderWithClient(<GmbWorkspace />);

    // Acme Coffee is listed first but not enabled, so the first USABLE location — Acme Bakery — is the
    // active one: it is named in the header as well as in the list.
    expect(await screen.findAllByText("Acme Bakery")).toHaveLength(2);
    expect(screen.getAllByText("Acme Coffee")).toHaveLength(1);
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getAllByText("owner@business.com").length).toBeGreaterThan(0);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("account=acc-1"), { scroll: false }));
  });

  it("never renders token or opaque-id data from the account payload", async () => {
    mockAccounts([makeAccount({ token_expires_at: "2099-01-01T00:00:00+00:00", google_user_id: "opaque-google-sub-XYZ" })]);
    mockLocations([makeLocation()]);
    const { container } = renderWithClient(<GmbWorkspace />);
    await screen.findAllByText("Acme Coffee");
    expect(container.innerHTML).not.toContain("opaque-google-sub-XYZ");
    expect(container.innerHTML).not.toContain("2099");
  });

  it("empty discovery → 'No locations found' empty state", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/no locations found for this google account/i)).toBeInTheDocument();
  });

  it("a rate-limited discovery shows friendly copy and is NOT retried until the user clicks", async () => {
    mockAccounts([makeAccount()]);
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => {
        calls++;
        return calls === 1 ? rateLimited() : HttpResponse.json(envelope([makeLocation()]));
      }),
    );
    renderWithClient(<GmbWorkspace />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);

    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect((await screen.findAllByText("Acme Coffee")).length).toBeGreaterThan(0);
    expect(calls).toBe(2);
  });

  it("a disconnected account shows the reconnect state and never runs discovery", async () => {
    mockAccounts([makeAccount({ connected: false })]);
    const counter = mockLocations([makeLocation()]);
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, () =>
        HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=r" })),
      ),
    );
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("This Google account is disconnected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /reconnect google account/i }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=r"));
    expect(counter.calls).toBe(0);
  });
});

describe("GmbWorkspace — discovery rate safety (component level)", () => {
  it("loads once; remounting with a warm cache and a window-focus event do not re-run discovery", async () => {
    mockAccounts([makeAccount()]);
    const counter = mockLocations([makeLocation()]);
    const first = renderWithClient(<GmbWorkspace />);
    await screen.findAllByText("Acme Coffee");
    expect(counter.calls).toBe(1);

    first.unmount();
    renderWithClient(<GmbWorkspace />, first.client);
    await screen.findAllByText("Acme Coffee");
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(counter.calls).toBe(1);
  });

  it("Refresh locations is the explicit trigger: one more discovery per click, disabled while it runs", async () => {
    mockAccounts([makeAccount()]);
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, async () => {
        calls++;
        if (calls > 1) await delay(120);
        return HttpResponse.json(envelope([makeLocation()]));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findAllByText("Acme Coffee");
    expect(calls).toBe(1);

    const refresh = screen.getByRole("button", { name: /refresh locations/i });
    await userEvent.click(refresh);

    const busy = await screen.findByRole("button", { name: /refreshing/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy); // a click while in flight must not start a second discovery
    await waitFor(() => expect(screen.getByRole("button", { name: /refresh locations/i })).toBeEnabled());
    expect(calls).toBe(2);
  });
});

describe("GmbWorkspace — enable / disable", () => {
  it("enable: button disabled with 'Enabling…' while in flight, exactly one request, then reflects the server response", async () => {
    mockAccounts([makeAccount()]);
    const counter = mockLocations([makeLocation()]);
    let enableCalls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/enable`, async () => {
        enableCalls++;
        await delay(120);
        return HttpResponse.json(envelope(makeLocation({ enabled: true, profile_sync_status: "OK" })));
      }),
    );
    renderWithClient(<GmbWorkspace />);

    const enable = await screen.findByRole("button", { name: "Enable Acme Coffee" });
    await userEvent.click(enable);
    const pending = await screen.findByRole("button", { name: "Enable Acme Coffee" });
    expect(pending).toBeDisabled();
    expect(pending).toHaveTextContent(/enabling/i);
    await userEvent.click(pending);

    expect(await screen.findByRole("button", { name: "Disable Acme Coffee" })).toBeEnabled();
    expect(screen.getByText("Enabled")).toBeInTheDocument();
    expect(enableCalls).toBe(1);
    expect(counter.calls).toBe(1); // enabling never re-runs live discovery
  });

  it("disable: goes through POST /disable and shows the server's state", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([makeLocation({ enabled: true })]);
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/disable`, async () => {
        await delay(80);
        return HttpResponse.json(envelope(makeLocation({ enabled: false })));
      }),
    );
    renderWithClient(<GmbWorkspace />);

    await userEvent.click(await screen.findByRole("button", { name: "Disable Acme Coffee" }));
    expect(await screen.findByRole("button", { name: "Disable Acme Coffee" })).toBeDisabled();
    expect(await screen.findByRole("button", { name: "Enable Acme Coffee" })).toBeEnabled();
    expect(screen.getByText("Not enabled")).toBeInTheDocument();
  });

  it("a rate-limited enable shows an inline message, is not retried, and stays user-retryable", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([makeLocation()]);
    let calls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/enable`, () => {
        calls++;
        return rateLimited();
      }),
    );
    renderWithClient(<GmbWorkspace />);

    await userEvent.click(await screen.findByRole("button", { name: "Enable Acme Coffee" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
    expect(screen.getByRole("button", { name: "Enable Acme Coffee" })).toBeEnabled();
  });

  it("an ownership 404 on enable is shown as not-found, not as a permissions problem", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([makeLocation()]);
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/enable`, () =>
        HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
      ),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Enable Acme Coffee" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't find that/i);
    expect(alert).not.toHaveTextContent(/permission|forbidden|not allowed/i);
  });
});

describe("GmbWorkspace — expired locations, verification, business status", () => {
  it("an EXPIRED location is never a blank card: placeholder title, refresh notice, enabled badge", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([makeExpiredLocation()]);
    renderWithClient(<GmbWorkspace />);

    expect((await screen.findAllByText("Location profile expired")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/profile data needs refreshing/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Enabled")).toBeInTheDocument(); // enabled may still be true
    expect(screen.getByRole("button", { name: /disable location profile expired/i })).toBeEnabled();
  });

  it("EXPIRED detail: refresh banner, every Google field 'Not available', and Refresh re-runs discovery", async () => {
    search = "account=acc-1&location=loc-x";
    mockAccounts([makeAccount()]);
    const counter = mockLocations([makeExpiredLocation({ id: "loc-x" })]);
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("Profile data needs refreshing")).toBeInTheDocument();
    const google = screen.getByRole("region", { name: /google profile/i });
    expect(within(google).getAllByText("Not available").length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole("region", { name: /in sendlo/i })).toHaveTextContent("Expired");

    await userEvent.click(screen.getByRole("button", { name: /refresh locations/i }));
    await waitFor(() => expect(counter.calls).toBe(2));
  });

  it("is_verified: null renders exactly like false — 'Not verified', never verified or pending", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([
      makeLocation({ id: "a", display_name: "Null Verified", is_verified: null }),
      makeLocation({ id: "b", display_name: "False Verified", is_verified: false }),
      makeLocation({ id: "c", display_name: "True Verified", is_verified: true }),
    ]);
    renderWithClient(<GmbWorkspace />);

    const rows = (await screen.findAllByRole("listitem")).filter((li) => li.textContent?.includes("Verified"));
    const byName = (n: string) => rows.find((r) => r.textContent?.includes(n))!;
    expect(within(byName("Null Verified")).getByText("Not verified")).toBeInTheDocument();
    expect(within(byName("False Verified")).getByText("Not verified")).toBeInTheDocument();
    expect(within(byName("Null Verified")).queryByText(/^verified$/i)).not.toBeInTheDocument();
    expect(within(byName("Null Verified")).queryByText(/pending|unknown/i)).not.toBeInTheDocument();
    expect(within(byName("True Verified")).getByText("Verified")).toBeInTheDocument();
  });

  it("detail: null is_verified says 'Not verified'", async () => {
    search = "account=acc-1&location=a";
    mockAccounts([makeAccount()]);
    mockLocations([makeLocation({ id: "a", is_verified: null })]);
    renderWithClient(<GmbWorkspace />);
    const google = await screen.findByRole("region", { name: /google profile/i });
    expect(within(google).getByText("Not verified")).toBeInTheDocument();
    expect(within(google).queryByText(/verified on google/i)).not.toBeInTheDocument();
  });

  it("business_status: known values get a label; an unknown Google value is shown raw and safely", async () => {
    mockAccounts([makeAccount()]);
    mockLocations([
      makeLocation({ id: "a", display_name: "Known", business_status: "CLOSED_TEMPORARILY" }),
      makeLocation({ id: "b", display_name: "Unknown", business_status: "SOME_BRAND_NEW_STATUS" }),
    ]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/Temporarily closed/)).toBeInTheDocument();
    expect(screen.getByText(/SOME_BRAND_NEW_STATUS/)).toBeInTheDocument();
  });

  it("detail: separates Google-derived profile data from Sendlo-owned state, with real values when present", async () => {
    search = "account=acc-1&location=loc-1";
    mockAccounts([makeAccount()]);
    mockLocations([
      makeLocation({
        enabled: true,
        phone_number: "+1-555-0100",
        website_uri: "https://acme.example",
        primary_category_name: "Coffee shop",
        business_status: "OPEN",
        profile_sync_status: "OK",
        review_sync_status: "FAILED",
        last_review_sync_error: "Google rate limit reached",
        regular_hours: { periods: [{ openDay: "MONDAY", openTime: { hours: 9 }, closeDay: "MONDAY", closeTime: { hours: 17 } }] },
      }),
    ]);
    renderWithClient(<GmbWorkspace />);

    const google = await screen.findByRole("region", { name: /google profile/i });
    expect(within(google).getByText("+1-555-0100")).toBeInTheDocument();
    expect(within(google).getByText("https://acme.example")).toBeInTheDocument();
    expect(within(google).getByText("Coffee shop")).toBeInTheDocument();
    expect(within(google).getByText("Open")).toBeInTheDocument();
    expect(within(google).getByText("Mon 09:00–17:00")).toBeInTheDocument();

    const sendlo = screen.getByRole("region", { name: /in sendlo/i });
    expect(within(sendlo).getByText(/failed/i)).toBeInTheDocument();
    expect(within(sendlo).getByText("Google rate limit reached")).toBeInTheDocument();
  });

  it("an unknown ?location= id is never opened: the list is shown, the param is dropped, and the user is told", async () => {
    search = "account=acc-1&location=does-not-exist";
    // Behave like the router: a replace really changes the URL the hooks read.
    replace.mockImplementation((url: string) => {
      search = new URL(url, "http://x").search.slice(1);
    });
    mockAccounts([makeAccount()]);
    mockLocations([makeLocation()]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/isn't on this google account/i)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /google profile/i })).not.toBeInTheDocument(); // no detail for a stranger's id
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.not.stringContaining("location="), { scroll: false }));
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/isn't on this google account/i)).not.toBeInTheDocument();
  });
});

describe("GmbWorkspace — Connection section: accounts + disconnect", () => {
  it("lists accounts, marks disconnected ones with Reconnect, and disconnects behind a confirmation", async () => {
    search = "account=acc-1&section=connection";
    const accounts = [makeAccount(), makeAccount({ id: "acc-2", email: "other@business.com", connected: false })];
    let disconnected = false;
    let accountListReads = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => {
        accountListReads++;
        return HttpResponse.json(envelope(disconnected ? accounts.map((a) => ({ ...a, connected: false })) : accounts));
      }),
      // The real backend's disconnect is BODYLESS: `data: null` plus a message only.
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () => {
        disconnected = true;
        return HttpResponse.json(envelope(null, "Google account disconnected"));
      }),
    );
    mockLocations([]);
    renderWithClient(<GmbWorkspace />);

    expect(await screen.findByText("Connected Google accounts")).toBeInTheDocument();
    const readsBefore = accountListReads;
    expect(screen.getByRole("button", { name: "Reconnect other@business.com" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Disconnect owner@business.com" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(disconnected).toBe(false); // nothing happens before the user confirms
    await userEvent.click(within(dialog).getByRole("button", { name: /^disconnect$/i }));

    await waitFor(() => expect(disconnected).toBe(true));
    expect(await screen.findByRole("button", { name: "Reconnect owner@business.com" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Disconnect owner@business.com" })).not.toBeInTheDocument();
    // A successful bodyless disconnect closes the dialog and shows no error of any kind.
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // …and the accounts list was re-read for the server's own answer.
    await waitFor(() => expect(accountListReads).toBeGreaterThan(readsBefore));
  });

  it("cancelling the confirmation sends no request", async () => {
    search = "account=acc-1&section=connection";
    mockAccounts([makeAccount()]);
    mockLocations([]);
    let calls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () => {
        calls++;
        return HttpResponse.json(envelope(null, "Google account disconnected"));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Disconnect owner@business.com" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /cancel/i }));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });

  it("a failed disconnect shows a safe error inside the dialog and is not retried", async () => {
    search = "account=acc-1&section=connection";
    mockAccounts([makeAccount()]);
    mockLocations([]);
    let calls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("bad gateway", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), {
          status: 502,
        });
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Disconnect owner@business.com" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /^disconnect$/i }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });

  it("Connect another account starts the OAuth flow", async () => {
    search = "account=acc-1&section=connection";
    mockAccounts([makeAccount()]);
    mockLocations([]);
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, () =>
        HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=n" })),
      ),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: /connect another account/i }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=n"));
  });
});
