import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  TEST_CONSENT_TEXT_VERSION,
  envelope,
  errorEnvelope,
  makeAutomation,
  makeConsent,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { AutomationStatus } from "@/components/gmb/automation-status";
import * as gmbConsent from "@/lib/gmbConsent";
import type { GmbAutomationSettings } from "@/types/gmb";

const SETTINGS_URL = `${GMB_BASE}/gmb/locations/loc-1/automation`;
const GRANT_URL = `${SETTINGS_URL}/consent`;
const REVOKE_URL = `${SETTINGS_URL}/consent/revoke`;

function serveSettings(s: GmbAutomationSettings) {
  server.use(http.get(SETTINGS_URL, () => HttpResponse.json(envelope(s))));
}

async function open(settings: GmbAutomationSettings) {
  serveSettings(settings);
  renderWithClient(<AutomationStatus locationId="loc-1" />);
  await screen.findByRole("heading", { name: /automation consent/i });
}

beforeEach(() => setAuthenticated());
afterEach(() => server.events.removeAllListeners());

describe("AutomationStatus — reply_mode presentation (24-26)", () => {
  it("DISABLED: shows the off state, no ON badge, no revoke button", async () => {
    await open(makeAutomation({ reply_mode: "DISABLED", automation_consent: null }));
    expect(screen.queryByText(/automation is on for this location/i)).not.toBeInTheDocument();
    expect(screen.getByText(/automation off/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /revoke automation consent/i })).not.toBeInTheDocument();
  });

  it("APPROVAL_REQUIRED: shows suggestions-only copy, offers Grant, no ON badge", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null }));
    expect(screen.queryByText(/automation is on for this location/i)).not.toBeInTheDocument();
    expect(screen.getByText(/suggestions only/i)).toBeInTheDocument();
    expect(screen.getByText(/nothing is ever published without you approving it/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /grant automation consent/i })).toBeInTheDocument();
  });

  it("AUTO_4_5 with an active consent: shows the explicit ON state and offers Revoke", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent() }));
    expect(screen.getByText(/automation is on for this location/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /revoke automation consent/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /grant automation consent/i })).not.toBeInTheDocument();
  });

  it("AUTO_4_5 with a REVOKED consent is not treated as active (defensive: backend should never return this combination, but the UI never crashes or claims ON)", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent({ revoked_at: "2026-09-22T00:00:00+00:00" }) }));
    expect(screen.queryByText(/automation is on for this location/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /grant automation consent/i })).toBeInTheDocument();
  });
});

describe("AutomationStatus — explanatory copy (30-32)", () => {
  it("always explains the 1-3★ owner-review behaviour", async () => {
    await open(makeAutomation());
    expect(screen.getByText(/1–3★ reviews are prepared for your review and are not automatically published/i)).toBeInTheDocument();
  });

  it("always explains the 4-5★ automatic behaviour", async () => {
    await open(makeAutomation());
    expect(screen.getByText(/4–5★ reviews can receive automatic replies/i)).toBeInTheDocument();
  });

  it("always explains rating-only (no comment) 4-5★ automation", async () => {
    await open(makeAutomation());
    expect(screen.getByText(/left with no written comment can also receive an automatic reply/i)).toBeInTheDocument();
  });

  it("explains there is no grace period before publication", async () => {
    await open(makeAutomation());
    expect(screen.getByText(/no waiting period before it's published/i)).toBeInTheDocument();
  });

  it("never claims Google endorses Sendlo", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent() }));
    expect(screen.getByText(/not endorsed by or affiliated with google/i)).toBeInTheDocument();
  });

  it("distinguishes Google account authorization from Sendlo automation consent", async () => {
    await open(makeAutomation());
    // The sentence is split by an <em>you</em> — match the text node fragments individually.
    expect(screen.getByText(/connecting your google account only lets sendlo read and reply to reviews when/i)).toBeInTheDocument();
    expect(screen.getByText(/choose to\. it does not by itself turn on automatic replies/i)).toBeInTheDocument();
  });

  it("never mentions internal implementation details like worker/process names", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent() }));
    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/worker|scanner|redis|cron/i);
  });
});

describe("AutomationStatus — consent metadata (29)", () => {
  it("shows granted/effective/version for an active consent", async () => {
    await open(
      makeAutomation({
        reply_mode: "AUTO_4_5",
        automation_consent: makeConsent({
          granted_at: "2026-09-21T10:00:00+00:00",
          effective_from: "2026-09-21T10:00:00+00:00",
          consent_text_version: "gmb-reply-automation-consent-2026-09-21-v1",
        }),
      }),
    );
    expect(screen.getByText(/consent version acknowledged/i)).toBeInTheDocument();
    expect(screen.getByText("gmb-reply-automation-consent-2026-09-21-v1")).toBeInTheDocument();
  });

  it("shows the revoked timestamp once revoked", async () => {
    await open(
      makeAutomation({
        reply_mode: "APPROVAL_REQUIRED",
        automation_consent: makeConsent({ revoked_at: "2026-09-22T09:00:00+00:00" }),
      }),
    );
    expect(screen.getByText(/^revoked:/i)).toBeInTheDocument();
  });

  it("says no consent has been granted when there is none at all", async () => {
    await open(makeAutomation({ automation_consent: null }));
    expect(screen.getByText(/no consent has been granted for this location yet/i)).toBeInTheDocument();
  });
});

describe("AutomationStatus — revoked_by_user_id (GMB-9H/9I §12/§19)", () => {
  // Single-owner-per-location product model (§12): this field is typed and parsed correctly, but this
  // component deliberately shows no dedicated "revoked by" UI — the existing display already omits
  // `granted_by_user_id` too, so adding one just for `revoked_by_user_id` would be an inconsistent,
  // low-value addition rather than meaningful audit UI. See the phase's final report for the full
  // reasoning.
  it("an active (unrevoked) consent with revoked_by_user_id: null renders normally, with no crash", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent({ revoked_by_user_id: null }) }));
    expect(screen.getByText(/automation is on for this location/i)).toBeInTheDocument();
  });

  it("a revoked consent's revoked_by_user_id is preserved through the typed contract without being displayed or leaking into any visible text", async () => {
    await open(
      makeAutomation({
        reply_mode: "APPROVAL_REQUIRED",
        automation_consent: makeConsent({ revoked_at: "2026-09-22T09:00:00+00:00", revoked_by_user_id: "user-who-revoked-1" }),
      }),
    );
    expect(screen.getByText(/^revoked:/i)).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toContain("user-who-revoked-1"); // no raw id leaked into the UI
  });

  it("revoked_by_user_id and granted_by_user_id are independent — different values for each never get confused or swapped", async () => {
    await open(
      makeAutomation({
        reply_mode: "APPROVAL_REQUIRED",
        automation_consent: makeConsent({
          granted_by_user_id: "user-who-granted",
          revoked_at: "2026-09-22T09:00:00+00:00",
          revoked_by_user_id: "user-who-revoked",
        }),
      }),
    );
    // Neither id is rendered (see this describe block's own comment) — the meaningful assertion is
    // that the component doesn't crash or misrender when the two differ, and the timestamp fields it
    // DOES show stay correctly sourced from `granted_at`/`revoked_at`, unaffected by which id is which.
    expect(screen.getByText(/^revoked:/i)).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(/user-who-granted|user-who-revoked/);
  });

  it("the revoke mutation's response (now including revoked_by_user_id) still drives the UI back to suggestions-only, exactly as before GMB-9H", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent() }));
    server.use(
      http.post(REVOKE_URL, () =>
        HttpResponse.json(
          envelope(
            makeAutomation({
              reply_mode: "APPROVAL_REQUIRED",
              automation_consent: makeConsent({ revoked_at: "2026-09-22T10:00:00+00:00", revoked_by_user_id: "owner-1" }),
            }),
          ),
        ),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: /revoke automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /^revoke consent$/i }));
    expect(await screen.findByText(/suggestions only/i)).toBeInTheDocument();
    expect(screen.getByText(/^revoked:/i)).toBeInTheDocument();
  });
});

describe("AutomationStatus — grant (27)", () => {
  it("requires deliberate confirmation: clicking Grant opens a dialog, sends nothing yet", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null }));
    let posted = false;
    server.use(http.post(GRANT_URL, () => ((posted = true), HttpResponse.json(errorEnvelope("unexpected")))));

    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/i authorize sendlo to automatically generate and publish replies/i);
    expect(dialog).toHaveTextContent(TEST_CONSENT_TEXT_VERSION);
    expect(posted).toBe(false);
  });

  it("confirming sends the exact required consent_text_version and re-baselines to AUTO_4_5", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null }));
    let body: Record<string, unknown> = {};
    server.use(
      http.post(GRANT_URL, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          envelope(
            makeAutomation({
              reply_mode: "AUTO_4_5",
              automation_consent: makeConsent({ consent_text_version: body.consent_text_version as string }),
            }),
          ),
        );
      }),
    );

    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /i agree — turn on automatic replies/i }));

    await waitFor(() => expect(body.consent_text_version).toBe(TEST_CONSENT_TEXT_VERSION));
    expect(await screen.findByText(/automation is on for this location/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("GMB-9H/9I §16.1/2: GET automation's current_consent_text_version is what the dialog shows — a DIFFERENT value from the usual test default proves it's read from the response, not any fixed literal", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null, current_consent_text_version: "gmb-consent-v-different-2099" }));
    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("gmb-consent-v-different-2099");
    expect(dialog).not.toHaveTextContent(TEST_CONSENT_TEXT_VERSION);
  });

  it("GMB-9H/9I §16.3/4: confirming submits exactly the CURRENT response's version, never a hardcoded fallback, even when it differs from every other fixture's usual value", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null, current_consent_text_version: "gmb-consent-v-different-2099" }));
    let body: Record<string, unknown> = {};
    server.use(
      http.post(GRANT_URL, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(envelope(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent({ consent_text_version: body.consent_text_version as string }) })));
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /i agree — turn on automatic replies/i }));
    await waitFor(() => expect(body.consent_text_version).toBe("gmb-consent-v-different-2099"));
    expect(body.consent_text_version).not.toBe(TEST_CONSENT_TEXT_VERSION);
  });

  it("GMB-9H/9I §16.5: a stale, already-revoked consent's OWN historical consent_text_version is never used as the value to submit for a NEW grant", async () => {
    // The location's most recent (revoked) consent recorded an OLDER version than what's currently
    // required — the grant dialog must use `current_consent_text_version`, never
    // `automation_consent.consent_text_version` (a frozen historical record of a PAST grant).
    await open(
      makeAutomation({
        reply_mode: "APPROVAL_REQUIRED",
        current_consent_text_version: "gmb-consent-v-live-2099",
        automation_consent: makeConsent({ consent_text_version: "gmb-consent-v-old-2020", revoked_at: "2026-01-01T00:00:00+00:00", revoked_by_user_id: "user-1" }),
      }),
    );
    let body: Record<string, unknown> = {};
    server.use(
      http.post(GRANT_URL, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(envelope(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent({ consent_text_version: body.consent_text_version as string }) })));
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("gmb-consent-v-live-2099");
    expect(dialog).not.toHaveTextContent("gmb-consent-v-old-2020");
    await userEvent.click(within(dialog).getByRole("button", { name: /i agree — turn on automatic replies/i }));
    await waitFor(() => expect(body.consent_text_version).toBe("gmb-consent-v-live-2099"));
  });

  it("GMB-9H/9I §16.7: a stale-version 422 from the backend is still surfaced as an error, never silently treated as success", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null }));
    server.use(
      http.post(GRANT_URL, () =>
        HttpResponse.json(errorEnvelope("consent_text_version does not match the current required version", [{ code: "VALIDATION_ERROR", message: "x" }]), { status: 422 }),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /i agree — turn on automatic replies/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/automation is on for this location/i)).not.toBeInTheDocument();
  });

  it("cancelling the grant dialog sends no request", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null }));
    let posted = false;
    server.use(http.post(GRANT_URL, () => ((posted = true), HttpResponse.json(errorEnvelope("unexpected")))));

    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(posted).toBe(false);
  });

  it("a duplicate-grant 409 surfaces as an error banner, never a silent success", async () => {
    await open(makeAutomation({ reply_mode: "APPROVAL_REQUIRED", automation_consent: null }));
    server.use(
      http.post(GRANT_URL, () =>
        HttpResponse.json(errorEnvelope("Consent already active", [{ code: "CONFLICT", message: "x" }]), { status: 409 }),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: /grant automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /i agree — turn on automatic replies/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/automation is on for this location/i)).not.toBeInTheDocument();
  });
});

describe("AutomationStatus — revoke (28)", () => {
  it("requires deliberate confirmation: clicking Revoke opens a destructive dialog, sends nothing yet", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent() }));
    let posted = false;
    server.use(http.post(REVOKE_URL, () => ((posted = true), HttpResponse.json(errorEnvelope("unexpected")))));

    await userEvent.click(screen.getByRole("button", { name: /revoke automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/stops all automatic 4–5★ replies for this location immediately/i);
    expect(posted).toBe(false);
  });

  it("confirming revokes and re-baselines to APPROVAL_REQUIRED with revoked_at set", async () => {
    await open(makeAutomation({ reply_mode: "AUTO_4_5", automation_consent: makeConsent() }));
    server.use(
      http.post(REVOKE_URL, () =>
        HttpResponse.json(
          envelope(
            makeAutomation({
              reply_mode: "APPROVAL_REQUIRED",
              automation_consent: makeConsent({ revoked_at: "2026-09-22T10:00:00+00:00" }),
            }),
          ),
        ),
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: /revoke automation consent/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /^revoke consent$/i }));

    expect(await screen.findByText(/suggestions only/i)).toBeInTheDocument();
    expect(screen.getByText(/^revoked:/i)).toBeInTheDocument();
    expect(screen.queryByText(/automation is on for this location/i)).not.toBeInTheDocument();
  });
});

describe("AutomationStatus — loading / error states", () => {
  it("shows a loading state before settings arrive", async () => {
    server.use(http.get(SETTINGS_URL, () => new Promise(() => {})));
    renderWithClient(<AutomationStatus locationId="loc-1" />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("shows a retryable error on load failure", async () => {
    let calls = 0;
    server.use(
      http.get(SETTINGS_URL, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
          : HttpResponse.json(envelope(makeAutomation()));
      }),
    );
    renderWithClient(<AutomationStatus locationId="loc-1" />);
    const alert = await screen.findByRole("alert");
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    await screen.findByRole("heading", { name: /automation consent/i });
    expect(calls).toBe(2);
  });
});

describe("GMB-9I §16.4: no hardcoded consent-text-version literal is the authoritative path any more", () => {
  it("src/lib/gmbConsent.ts exports no GMB_CONSENT_TEXT_VERSION constant", () => {
    expect((gmbConsent as Record<string, unknown>).GMB_CONSENT_TEXT_VERSION).toBeUndefined();
  });

  it("no production source file under src/ ever IMPORTS or DECLARES a 'GMB_CONSENT_TEXT_VERSION' symbol (prose explaining its removal, in a docstring, is fine — this checks real usage, not comments)", () => {
    const root = join(process.cwd(), "src");
    const usage = /\b(import\s*\{[^}]*\bGMB_CONSENT_TEXT_VERSION\b|export\s+const\s+GMB_CONSENT_TEXT_VERSION\b|GMB_CONSENT_TEXT_VERSION\s*[:=])/;
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        if (entry === "__tests__" || entry.startsWith(".")) continue;
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry) && usage.test(readFileSync(full, "utf8"))) offenders.push(full);
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
