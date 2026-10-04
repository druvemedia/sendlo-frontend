import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAutomation,
  makePostAutomation,
  makePostConsent,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { PostAutomationStatus, POST_REVOKE_EXPLANATION } from "@/components/gmb/post-automation-status";
import { GMB_POST_CONSENT_TEXT } from "@/lib/gmbPostAutomation";
import { qk } from "@/lib/queryKeys";
import type { GmbPostAutomation } from "@/types/gmb";

// GMB-12H-2: the location card for recurring-post auto-approval.

const AUTO_URL = `${GMB_BASE}/gmb/locations/loc-1/automation/posts`;
const seen: string[] = [];
const count = (entry: string) => seen.filter((s) => s === entry).length;

function serve(state: GmbPostAutomation) {
  server.use(http.get(AUTO_URL, () => HttpResponse.json(envelope(state))));
}
async function open(state: GmbPostAutomation) {
  serve(state);
  const utils = renderWithClient(<PostAutomationStatus locationId="loc-1" />);
  await screen.findByRole("heading", { name: /consent for automatic approval/i });
  return utils;
}
const btn = (name: string | RegExp) => screen.queryByRole("button", { name });
const active = makePostConsent();
const consented = makePostAutomation({ post_mode: "AUTO_SERIES", effective_post_mode: "AUTO_SERIES", post_automation_consent: active });

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("status — the backend's effective mode is the only signal", () => {
  it("APPROVAL_REQUIRED with no consent shows OFF", async () => {
    await open(makePostAutomation());
    expect(screen.getByText(/automatic approval is off/i)).toBeInTheDocument();
    expect(screen.queryByText(/automatic approval is on/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no consent has been given/i)).toBeInTheDocument();
  });

  it("shows an active consent's granted date and acknowledged version", async () => {
    await open(consented);
    expect(screen.getByText(/consent version acknowledged/i).parentElement).toHaveTextContent(active.consent_text_version);
    expect(screen.getByText(/^granted/i)).toBeInTheDocument();
  });

  it("ON only when effective_post_mode is AUTO_SERIES — never from post_mode or consent alone", async () => {
    const { unmount } = await open({ ...consented, effective_post_mode: "APPROVAL_REQUIRED" });
    expect(screen.getByText(/automatic approval is off/i)).toBeInTheDocument();
    unmount();
    await open(consented);
    expect(screen.getByText(/automatic approval is on/i)).toBeInTheDocument();
  });

  it("feature unavailable: says so and offers no way to enable it", async () => {
    await open(makePostAutomation({ feature_enabled: false }));
    expect(screen.getByText(/isn't available yet/i)).toBeInTheDocument();
    expect(btn(/review and agree/i)).not.toBeInTheDocument();
    expect(btn(/turn on automatic approval/i)).not.toBeInTheDocument();
  });

  it("feature unavailable but consent active: the way OUT (revoke / turn off) is still offered", async () => {
    await open({ ...consented, feature_enabled: false, effective_post_mode: "APPROVAL_REQUIRED" });
    expect(btn(/revoke consent/i)).toBeInTheDocument();
    expect(btn(/turn off automatic approval/i)).toBeInTheDocument();
    expect(btn(/turn on automatic approval/i)).not.toBeInTheDocument();
  });

  it("location automation off: explains it and offers no enable path", async () => {
    await open(makePostAutomation({ automation_status: "AUTOMATION_DISABLED" }));
    expect(screen.getByText(/automation is turned off for this location/i)).toBeInTheDocument();
    expect(btn(/review and agree/i)).not.toBeInTheDocument();
  });

  it("an outdated consent version is not treated as active", async () => {
    await open(makePostAutomation({ post_automation_consent: makePostConsent({ consent_text_version: "old-v0" }) }));
    expect(screen.getByText(/consent text has changed/i)).toBeInTheDocument();
    expect(btn(/turn on automatic approval/i)).not.toBeInTheDocument();
    expect(btn(/revoke consent/i)).toBeInTheDocument();
  });
});

describe("grant", () => {
  it("shows the consent text and the backend's live version, requires the acknowledgement, and sends exactly that version", async () => {
    let body: unknown;
    const state = makePostAutomation({ current_post_consent_text_version: "server-live-v9" });
    server.use(http.post(`${AUTO_URL}/consent`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ ...state, post_mode: "AUTO_SERIES", effective_post_mode: "AUTO_SERIES", post_automation_consent: makePostConsent({ consent_text_version: "server-live-v9" }) }));
    }));
    const user = userEvent.setup();
    const { client } = await open(state);

    await user.click(btn(/review and agree/i)!);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(GMB_POST_CONSENT_TEXT)).toBeInTheDocument();
    expect(within(dialog).getByText(/server-live-v9/)).toBeInTheDocument();
    const confirm = within(dialog).getByRole("button", { name: /i agree/i });
    expect(confirm).toBeDisabled(); // explicit acknowledgement first
    expect(count("POST /locations/loc-1/automation/posts/consent")).toBe(0);

    await user.click(within(dialog).getByRole("checkbox", { name: /read and agree/i }));
    await user.click(confirm);

    await waitFor(() => expect(body).toEqual({ consent_text_version: "server-live-v9" }));
    expect(await screen.findByText(/automatic approval is on/i)).toBeInTheDocument();
    expect(client.getQueryData<GmbPostAutomation>(qk.gmbPostAutomation("loc-1"))?.effective_post_mode).toBe("AUTO_SERIES");
    expect(screen.getByText(/consent recorded/i)).toBeInTheDocument();
  });

  it.each([
    [409, "Post automation consent has already been granted for this location. Revoke it before granting again.", /consent is already active/i],
    [422, "The consent text you acknowledged is out of date. Reload and try again.", /consent text was updated/i],
    [409, "Automation is turned off for this location. Turn it on before granting consent.", /turn it on in the review reply settings/i],
  ])("%i shows fixed copy, never AUTO, and re-reads the server state", async (status, message, copy) => {
    server.use(http.post(`${AUTO_URL}/consent`, () => HttpResponse.json(errorEnvelope(message, [{ code: status === 409 ? "CONFLICT" : "VALIDATION_ERROR", message }]), { status })));
    const user = userEvent.setup();
    await open(makePostAutomation());
    await user.click(btn(/review and agree/i)!);
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("checkbox", { name: /read and agree/i }));
    await user.click(within(dialog).getByRole("button", { name: /i agree/i }));

    expect(await screen.findByText(copy)).toBeInTheDocument();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(screen.getByText(/automatic approval is off/i)).toBeInTheDocument();
    await waitFor(() => expect(count("GET /locations/loc-1/automation/posts")).toBe(2)); // initial + re-read
  });
});

describe("revoke", () => {
  it("confirmation explains cancellation, manual review and that published posts are unaffected", async () => {
    const user = userEvent.setup();
    await open(consented);
    await user.click(btn(/revoke consent/i)!);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(POST_REVOKE_EXPLANATION)).toBeInTheDocument();
    expect(POST_REVOKE_EXPLANATION).toMatch(/cancelled/i);
    expect(POST_REVOKE_EXPLANATION).toMatch(/return to your review/i);
    expect(POST_REVOKE_EXPLANATION).toMatch(/already published are not affected/i);
    await user.click(within(dialog).getByRole("button", { name: /cancel/i }));
    expect(count("POST /locations/loc-1/automation/posts/consent/revoke")).toBe(0);
  });

  it("succeeds, shows OFF from the server response, and invalidates posts, post details, series and occurrences", async () => {
    server.use(http.post(`${AUTO_URL}/consent/revoke`, () =>
      HttpResponse.json(envelope(makePostAutomation({ post_automation_consent: makePostConsent({ revoked_at: "2026-10-04T12:00:00Z" }) }))),
    ));
    const user = userEvent.setup();
    const { client } = await open(consented);
    const keys = [
      qk.gmbPosts("loc-1", 1, 20),
      qk.gmbPost("post-1"),
      [...qk.gmbPostSeriesAll("loc-1"), 1, 20],
      qk.gmbPostSeries("series-1"),
      qk.gmbSeriesOccurrences("series-1", 1),
      qk.gmbPosts("loc-OTHER", 1, 20),
    ];
    for (const k of keys) client.setQueryData(k, { seeded: true });

    await user.click(btn(/revoke consent/i)!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: /revoke consent/i }));

    expect(await screen.findByText(/automatic approval is off/i)).toBeInTheDocument();
    expect(screen.getByText(/consent revoked/i)).toBeInTheDocument();
    expect(btn(/revoke consent/i)).not.toBeInTheDocument();
    for (const k of keys.slice(0, 5)) expect(client.getQueryState(k)?.isInvalidated).toBe(true);
    expect(client.getQueryState(keys[5])?.isInvalidated).toBe(false); // another location is untouched
  });
});

describe("mode", () => {
  it("without active consent there is no way to turn AUTO_SERIES on", async () => {
    await open(makePostAutomation());
    expect(btn(/turn on automatic approval/i)).not.toBeInTheDocument();
  });

  it("turning on goes through the backend; the UI follows the server's effective state", async () => {
    let body: unknown;
    const state = makePostAutomation({ post_automation_consent: active });
    // The server accepted the mode but (e.g. feature off) does not make it effective.
    server.use(http.put(AUTO_URL, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ ...state, post_mode: "AUTO_SERIES", effective_post_mode: "APPROVAL_REQUIRED" }));
    }));
    const user = userEvent.setup();
    await open(state);
    await user.click(btn(/turn on automatic approval/i)!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: /^turn on$/i }));
    await waitFor(() => expect(body).toEqual({ post_mode: "AUTO_SERIES" }));
    await screen.findByText(/^saved\./i);
    expect(screen.getByText(/automatic approval is off/i)).toBeInTheDocument(); // effective state wins
  });

  it("a 409 never leaves an optimistic ON state and re-reads the server", async () => {
    const state = makePostAutomation({ post_automation_consent: active });
    const msg = "Grant post automation consent before turning on automatic approval.";
    server.use(http.put(AUTO_URL, () => HttpResponse.json(errorEnvelope(msg, [{ code: "CONFLICT", message: msg }]), { status: 409 })));
    const user = userEvent.setup();
    await open(state);
    await user.click(btn(/turn on automatic approval/i)!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: /^turn on$/i }));
    expect(await screen.findByText(/agree to automatic approval for this location before turning it on/i)).toBeInTheDocument();
    expect(screen.getByText(/automatic approval is off/i)).toBeInTheDocument();
    await waitFor(() => expect(count("GET /locations/loc-1/automation/posts")).toBe(2));
  });

  it("turning off explains the withdrawal and sends APPROVAL_REQUIRED", async () => {
    let body: unknown;
    server.use(http.put(AUTO_URL, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ ...consented, post_mode: "APPROVAL_REQUIRED", effective_post_mode: "APPROVAL_REQUIRED" }));
    }));
    const user = userEvent.setup();
    await open(consented);
    await user.click(btn(/turn off automatic approval/i)!);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/return to your review/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /^turn off$/i }));
    await waitFor(() => expect(body).toEqual({ post_mode: "APPROVAL_REQUIRED" }));
    expect(await screen.findByText(/automatic approval is off/i)).toBeInTheDocument();
  });
});

describe("follows the review-reply kill switch without sending its own reply request", () => {
  it("re-reads post automation and invalidates posts when the cached reply status becomes DISABLED", async () => {
    const { client } = await open(consented);
    client.setQueryData(qk.gmbAutomation("loc-1"), makeAutomation({ status: "AUTOMATION_ENABLED" }));
    client.setQueryData(qk.gmbPosts("loc-1", 1, 20), { seeded: true });
    await waitFor(() => expect(count("GET /locations/loc-1/automation/posts")).toBe(1));
    serve(makePostAutomation({ post_automation_consent: active, automation_status: "AUTOMATION_DISABLED" }));

    client.setQueryData(qk.gmbAutomation("loc-1"), makeAutomation({ status: "AUTOMATION_DISABLED" }));

    await waitFor(() => expect(count("GET /locations/loc-1/automation/posts")).toBe(2));
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20))?.isInvalidated).toBe(true);
    expect(count("GET /locations/loc-1/automation")).toBe(0);
  });
});
