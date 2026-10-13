import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeAccount, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";

/**
 * GMB-RECOVERY-1: what the owner sees on /gmb when the first accounts load hits a transient gateway
 * failure (production: 502s while a backend container is replaced). Real retry predicates; only the
 * waits are shortened (see `lib/__tests__/gmbReadRetry.test.ts` for the real delays).
 */
vi.mock("@/lib/gmbReadRetry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/gmbReadRetry")>()),
  gmbAccountsRetryDelay: () => 5,
  gmbLocationsRetryDelay: () => 5,
}));

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const badGateway = () =>
  HttpResponse.json(errorEnvelope("bad gateway", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });

function accountsSequence(responses: Array<() => Response>) {
  const counter = { calls: 0 };
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => {
      const r = responses[Math.min(counter.calls, responses.length - 1)];
      counter.calls++;
      return r();
    }),
  );
  return counter;
}

beforeEach(() => {
  search = "account=acc-1";
  vi.stubGlobal("location", { ...window.location, assign: vi.fn() });
  setAuthenticated();
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([]))),
    http.get(`${GMB_BASE}/gmb/locations/:locationId/context`, () => HttpResponse.json(envelope(null))),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("GmbWorkspace — recovery from transient gateway failures", () => {
  it("a 502 on the first accounts load recovers on its own and the workspace renders", async () => {
    const c = accountsSequence([badGateway, () => HttpResponse.json(envelope([makeAccount()]))]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Google Business workspace")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(c.calls).toBe(2);
  });

  it("persistent 502s: bounded retries, then a Sendlo (not Google) message with a working Try again", async () => {
    const c = accountsSequence([badGateway, badGateway, badGateway, () => HttpResponse.json(envelope([makeAccount()]))]);
    renderWithClient(<GmbWorkspace />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Sendlo is temporarily unavailable. Please try again shortly.");
    expect(alert).not.toHaveTextContent(/google/i);
    await new Promise((r) => setTimeout(r, 60));
    expect(c.calls).toBe(3);

    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Google Business workspace")).toBeInTheDocument();
    await waitFor(() => expect(c.calls).toBe(4));
  });
});
