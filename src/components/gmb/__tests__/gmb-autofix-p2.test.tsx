import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, makeAccount, makeLocation, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { resetAuditMemory } from "@/lib/gmbAudit";
import { liveDescriptionIssues, proposalIdentity } from "@/lib/gmbFix";
import type { GmbAuditAction, GmbAuditFix } from "@/types/gmb";

/* GMB-AUTOFIX-P2 FixPanel: draft, review, edit, consent + approve, progress, failures, quota, reconnect. The UI
 * never says a proposal is published before Google confirms it. */

let search = "account=acc-1&section=actions&location=loc-1";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn((u: string) => { search = new URL(u, "http://x").search.slice(1); }), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const assign = vi.fn();
const CURRENT = "Skyra Dental is a dentist in Badlapur.";
const PROPOSED = "Skyra Dental is a family dental clinic in Badlapur offering root canal treatment.";

function action(over: Partial<GmbAuditAction> = {}): GmbAuditAction {
  return {
    id: "act-1", location_id: "loc-1", check_id: "PRF_002", severity: "HIGH", impact_area: "PROFILE", area: "PROFILE",
    title: "Business description is present", recommendation: "Add a description.", sendlo_action: null, last_outcome: "FAIL",
    status: "OPEN", status_changed_at: null, completed_at: null, dismissed_at: null, dismiss_reason: null,
    verification: "PENDING", verified_at: null, verified_by_audit_id: null, first_detected_at: "2026-11-20T10:00:00+00:00",
    last_detected_at: "2026-11-20T10:00:00+00:00", times_detected: 1,
    source: { audit_id: "aud-9", finding_id: "F-001", audit_available: true, first_audit_id: "aud-9", first_finding_id: "F-001" },
    expires_at: "2026-12-20T10:00:00+00:00", version: 1,
    fix: { mode: "AI_PROPOSAL", workflow: null, manual: { key: "DESCRIPTION", url: "https://business.google.com/", steps: ["Open your profile."] },
           proposal: { kind: "DESCRIPTION", sources: ["AI", "OWNER"] } },
    ...over,
  };
}

function fix(over: Partial<GmbAuditFix> = {}): GmbAuditFix {
  return {
    id: "fix-1", action_id: "act-1", location_id: "loc-1", check_id: "PRF_002", fix_kind: "DESCRIPTION", status: "PROPOSED",
    version: 2, is_terminal: false, proposal_source: "AI", owner_edited: false, content_available: true,
    values: { current: CURRENT, proposed: PROPOSED, approved: null }, proposed_value_hash: "h".repeat(64), max_length: 750,
    validation: [], ai: { provider: "template", model: "template" }, approval: null,
    execution: { attempt_count: 0, next_attempt_at: null, write_started: false, failure_code: null, failure_retryable: false,
                 google_result_code: null, applied_at: null, readback_checked_at: null, pending_recheck_until: null },
    allowed: { edit: true, approve: true, reject: true, cancel: true, retry: false, regenerate: true },
    in_progress: false, proposal_expires_at: "2026-11-30T10:00:00+00:00", proposal_expired: false,
    content_expires_at: "2026-12-23T10:00:00+00:00", created_at: "2026-11-23T10:00:00+00:00",
    updated_at: "2026-11-23T10:00:00+00:00", completed_at: null,
    ...over,
  };
}

const QUOTA = { used: 3, limit: 20, remaining: 17, resets_at: "2026-12-01T00:00:00+00:00" };
let fixes: GmbAuditFix[] = [];
const calls: Array<{ method: string; path: string; body: unknown; headers: Record<string, string> }> = [];

function serve(items: GmbAuditAction[] = [action()]) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/actions`, () =>
      HttpResponse.json({ ...envelope(items), metadata: { request_id: "r", page: 1, page_size: 10, total: items.length } })),
    http.get(`${GMB_BASE}/gmb/actions/summary`, () => HttpResponse.json(envelope({ open: 1, completed: 0, dismissed: 0, fixed: 0 }))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/fixes`, () => HttpResponse.json(envelope(fixes))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/fix-quota`, () => HttpResponse.json(envelope(QUOTA))),
  );
}

function record(method: string) {
  return async ({ request }: { request: Request }) => {
    const body = request.method === "GET" ? null : await request.json().catch(() => null);
    calls.push({ method, path: new URL(request.url).pathname, body, headers: Object.fromEntries(request.headers.entries()) });
  };
}

async function card(): Promise<HTMLElement> {
  const region = await screen.findByRole("region", { name: "Action Center" });
  return (await within(region).findAllByRole("listitem"))[0];
}

beforeEach(() => {
  search = "account=acc-1&section=actions&location=loc-1";
  fixes = [];
  calls.length = 0;
  assign.mockClear();
  vi.stubGlobal("location", { ...window.location, assign });
  resetAuditMemory();
  setAuthenticated();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("live description hints", () => {
  it("flag what the server would reject, without rewriting", () => {
    expect(liveDescriptionIssues("").map((i) => i.code)).toEqual(["empty"]);
    expect(liveDescriptionIssues("Call +91 98765 43210 or visit www.skyra.in").map((i) => i.code)).toEqual(["contains_url", "contains_phone"]);
    expect(liveDescriptionIssues("x".repeat(751)).map((i) => i.code)).toEqual(["too_long"]);
    expect(liveDescriptionIssues(PROPOSED)).toEqual([]);
  });
});

describe("FixPanel (GMB-AUTOFIX-P2)", () => {
  it("drafts with AI (idempotent request), shows quota, and never claims it is published", async () => {
    serve();
    server.use(
      http.post(`${GMB_BASE}/gmb/actions/act-1/fixes`, async (ctx) => {
        await record("POST")(ctx);
        fixes = [fix()];
        return HttpResponse.json(envelope({ fix: fix(), quota: { ...QUOTA, used: 4, remaining: 16 }, created: true }), { status: 201 });
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    const panel = within(item).getByRole("region", { name: "Fix with Sendlo" });
    expect(await within(panel).findByText(/Nothing is published until you approve the exact text/)).toBeInTheDocument();
    expect(await within(panel).findByText(/17 of 20 AI drafts left this month · resets 1 Dec 2026 \(UTC\)/)).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole("button", { name: /Draft with AI/ }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ source: "AI" });
    expect(calls[0].headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(await within(panel).findByTestId("fix-proposed")).toHaveTextContent(PROPOSED);
    expect(within(panel).getByTestId("fix-current")).toHaveTextContent(CURRENT);
    expect(panel).toHaveTextContent("Proposed — not published");
    expect(panel).not.toHaveTextContent("Live on Google");
    // The manual alternative is still offered.
    expect(within(item).getByText("Fix this on Google")).toBeInTheDocument();
  });

  it("approval needs the explicit consent checkbox and sends version, hash and consent", async () => {
    fixes = [fix()];
    serve();
    server.use(
      http.post(`${GMB_BASE}/gmb/fixes/fix-1/approve`, async (ctx) => {
        await record("POST")(ctx);
        return HttpResponse.json(envelope(fix({ status: "APPROVED", in_progress: true })));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    const approve = await within(panel).findByRole("button", { name: "Approve and publish" });
    expect(approve).toBeDisabled();
    await userEvent.click(within(panel).getByRole("checkbox", { name: /publishing exactly this text/ }));
    expect(approve).toBeEnabled();
    await userEvent.click(approve);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ expected_version: 2, approved_value_hash: "h".repeat(64), consent: true });
  });

  it("edits are validated live, saved with the version, and block approval until saved", async () => {
    fixes = [fix()];
    serve();
    server.use(
      http.put(`${GMB_BASE}/gmb/fixes/fix-1`, async (ctx) => {
        await record("PUT")(ctx);
        return HttpResponse.json(envelope(fix({ version: 3, owner_edited: true })));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    await userEvent.click(await within(panel).findByRole("button", { name: "Edit text" }));
    expect(within(panel).queryByRole("button", { name: "Approve and publish" })).not.toBeInTheDocument();
    const box = within(panel).getByRole("textbox", { name: "Business description" });
    await userEvent.clear(box);
    await userEvent.type(box, "Call 98765 43210 today");
    expect(within(panel).getByRole("list", { name: "Description issues" })).toHaveTextContent("Remove phone numbers.");
    expect(within(panel).getByRole("button", { name: "Save changes" })).toBeDisabled();
    await userEvent.clear(box);
    await userEvent.type(box, "Skyra Dental is a dentist in Badlapur.");
    await userEvent.click(within(panel).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ text: "Skyra Dental is a dentist in Badlapur.", expected_version: 2 });
  });

  it("owner-written text is sent as an OWNER proposal", async () => {
    serve();
    server.use(
      http.post(`${GMB_BASE}/gmb/actions/act-1/fixes`, async (ctx) => {
        await record("POST")(ctx);
        return HttpResponse.json(envelope({ fix: fix({ proposal_source: "OWNER" }), quota: QUOTA }), { status: 201 });
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    await userEvent.click(await within(panel).findByRole("button", { name: /Write it myself/ }));
    await userEvent.type(within(panel).getByRole("textbox", { name: "Business description" }), "My own words about Skyra Dental.");
    await userEvent.click(within(panel).getByRole("button", { name: "Save as proposal" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ source: "OWNER", text: "My own words about Skyra Dental." });
  });

  it.each([
    [429, "PROPOSAL_LIMIT_REACHED", { resets_at: "2026-12-01T00:00:00+00:00" }, "This location has used all its AI drafts for this month. It resets on 1 Dec 2026."],
    [403, "PLAN_REQUIRED", {}, "AI fixes are available on paid plans."],
    [503, "ENTITLEMENT_UNAVAILABLE", {}, "We couldn't confirm your plan right now."],
    [502, "FACTS_UNAVAILABLE", {}, "We couldn't read your profile from Google to check the text. Nothing was changed"],
  ])("explains a %s %s", async (status, code, extra, text) => {
    serve();
    server.use(
      http.post(`${GMB_BASE}/gmb/actions/act-1/fixes`, () =>
        HttpResponse.json({ success: false, message: "x", data: null, errors: [{ code, message: "x", ...extra }], metadata: null }, { status })),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    await userEvent.click(await within(panel).findByRole("button", { name: /Draft with AI/ }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent(text);
  });

  it("GOOGLE_AUTH_FAILED gives a clear reconnect-required state that starts the reconnect flow", async () => {
    serve();
    let connectBody: unknown;
    server.use(
      http.post(`${GMB_BASE}/gmb/actions/act-1/fixes`, () =>
        HttpResponse.json({ success: false, message: "x", data: null,
                            errors: [{ code: "GOOGLE_AUTH_FAILED", reason: "GOOGLE_AUTH_FAILED", message: "x" }], metadata: null },
                          { status: 409 })),
      http.post(`${GMB_BASE}/gmb/oauth/connect`, async ({ request }) => {
        connectBody = await request.json();
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=s" }));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    await userEvent.click(await within(panel).findByRole("button", { name: /Draft with AI/ }));
    const alert = await within(panel).findByRole("alert");
    expect(alert).toHaveTextContent("Reconnect Google, then try again");
    await userEvent.click(within(alert).getByRole("button", { name: /Reconnect Google/ }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=s"));
    expect(connectBody).toEqual({ platform: "web" });
  });

  it("a fix that failed on a dead Google grant offers reconnect; a retryable one offers Try again", async () => {
    fixes = [fix({ status: "FAILED", is_terminal: true, execution: { ...fix().execution, failure_code: "google_auth_failed" },
                   allowed: { edit: false, approve: false, reject: false, cancel: false, retry: false, regenerate: false } })];
    serve();
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    expect(await within(panel).findByRole("button", { name: /Reconnect Google/ })).toBeInTheDocument();
    expect(panel).toHaveTextContent("Google rejected Sendlo's access");
  });

  it("retry re-queues the same approved text", async () => {
    fixes = [fix({ status: "FAILED", approval: { approved_at: "2026-11-23T10:00:00Z", consent_text_version: "fix-consent-1" },
                   execution: { ...fix().execution, failure_code: "attempts_exhausted", failure_retryable: true },
                   allowed: { edit: false, approve: false, reject: false, cancel: false, retry: true, regenerate: false } })];
    serve();
    server.use(
      http.post(`${GMB_BASE}/gmb/fixes/fix-1/retry`, async (ctx) => {
        await record("POST")(ctx);
        return HttpResponse.json(envelope(fix({ status: "APPROVED" })));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    await userEvent.click(await within(panel).findByRole("button", { name: "Try again" }));
    expect(panel).toHaveTextContent("Google couldn't be reached after several tries");
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ expected_version: 2 });
  });

  it.each([
    ["EXECUTING", "Sending to Google…"],
    ["ACCEPTED_PENDING_GOOGLE", "Sent — waiting for Google's review"],
    ["APPLIED", "Live on Google — the next audit will confirm the item is fixed."],
  ])("shows progress for %s", async (status, text) => {
    fixes = [fix({ status, in_progress: status !== "APPLIED" })];
    serve();
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    expect(await within(panel).findByRole("status")).toHaveTextContent(text);
    expect(within(panel).getByRole("list", { name: "Progress" })).toBeInTheDocument();
  });

  it("a stale draft explains Sendlo did not overwrite the owner's change", async () => {
    fixes = [fix({ status: "STALE", allowed: { edit: false, approve: false, reject: true, cancel: true, retry: false, regenerate: true } })];
    serve();
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Sendlo didn't overwrite it");
    expect(within(panel).getByRole("button", { name: "New AI draft" })).toBeInTheDocument();
  });

  it("shows proposal expiry and hides text once Google's 30-day limit passed", async () => {
    fixes = [fix({ content_available: false, values: null, proposed_value_hash: null,
                   allowed: { edit: false, approve: false, reject: true, cancel: true, retry: false, regenerate: true } })];
    serve();
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    expect(await within(panel).findByText(/no longer stored/)).toBeInTheDocument();
    expect(panel).toHaveTextContent("expires on 30 Nov 2026 (UTC)");
    expect(within(panel).queryByRole("button", { name: "Approve and publish" })).not.toBeInTheDocument();
  });

  it("without AI_PROPOSAL (flag off) no FixPanel is shown", async () => {
    serve([action({ fix: { mode: "MANUAL_OUTSIDE", workflow: null, manual: { key: "DESCRIPTION", url: "https://business.google.com/", steps: ["Open."] } } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(within(item).queryByRole("region", { name: "Fix with Sendlo" })).not.toBeInTheDocument();
    expect(item).toHaveTextContent("Fix this on Google");
  });
});

describe("Consent is bound to one exact proposal (audit M1)", () => {
  it("the identity changes with the fix id, the version and the text hash", () => {
    const base = fix();
    expect(proposalIdentity(base)).toBe(proposalIdentity(fix()));
    expect(proposalIdentity(fix({ id: "fix-2" }))).not.toBe(proposalIdentity(base));
    expect(proposalIdentity(fix({ version: 3 }))).not.toBe(proposalIdentity(base));
    expect(proposalIdentity(fix({ proposed_value_hash: "j".repeat(64) }))).not.toBe(proposalIdentity(base));
  });

  it("a regenerated draft never inherits the previous draft's consent", async () => {
    const NEW_TEXT = "Skyra Dental is a family dental clinic in Badlapur for check-ups and cleaning.";
    const regenerated = fix({ id: "fix-2", version: 1, proposed_value_hash: "j".repeat(64),
                              values: { current: CURRENT, proposed: NEW_TEXT, approved: null } });
    fixes = [fix()];
    serve();
    server.use(
      http.post(`${GMB_BASE}/gmb/fixes/fix-1/regenerate`, async (ctx) => {
        await record("POST")(ctx);
        fixes = [regenerated, fix({ status: "SUPERSEDED", is_terminal: true })];
        return HttpResponse.json(envelope({ fix: regenerated, quota: QUOTA }), { status: 201 });
      }),
      http.post(`${GMB_BASE}/gmb/fixes/fix-2/approve`, async (ctx) => {
        await record("POST")(ctx);
        return HttpResponse.json(envelope({ ...regenerated, status: "APPROVED" }));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    const box = await within(panel).findByRole("checkbox", { name: /publishing exactly this text/ });
    await userEvent.click(box);
    expect(box).toBeChecked();
    expect(within(panel).getByRole("button", { name: "Approve and publish" })).toBeEnabled();

    await userEvent.click(within(panel).getByRole("button", { name: "New AI draft" }));
    expect(await within(panel).findByText(NEW_TEXT)).toBeInTheDocument();

    const fresh = within(panel).getByRole("checkbox", { name: /publishing exactly this text/ });
    expect(fresh).not.toBeChecked();
    expect(within(panel).getByRole("button", { name: "Approve and publish" })).toBeDisabled();

    await userEvent.click(fresh); // consent must be given again, for THIS text
    await userEvent.click(within(panel).getByRole("button", { name: "Approve and publish" }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith("/fix-2/approve"))).toBe(true));
    const sent = calls.find((c) => c.path.endsWith("/fix-2/approve"));
    expect(sent?.body).toEqual({ expected_version: 1, approved_value_hash: "j".repeat(64), consent: true });
    expect(calls.some((c) => c.path.endsWith("/fix-1/approve"))).toBe(false);
  });

  it("an edited proposal (new version and text) needs fresh consent", async () => {
    const EDITED = "Skyra Dental is a dentist in Badlapur.";
    const edited = fix({ version: 3, owner_edited: true, proposed_value_hash: "e".repeat(64),
                         values: { current: CURRENT, proposed: EDITED, approved: null } });
    fixes = [fix()];
    serve();
    server.use(
      http.put(`${GMB_BASE}/gmb/fixes/fix-1`, async (ctx) => {
        await record("PUT")(ctx);
        fixes = [edited];
        return HttpResponse.json(envelope(edited));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    await userEvent.click(await within(panel).findByRole("checkbox", { name: /publishing exactly this text/ }));
    await userEvent.click(within(panel).getByRole("button", { name: "Edit text" }));
    const editor = within(panel).getByRole("textbox", { name: "Business description" });
    await userEvent.clear(editor);
    await userEvent.type(editor, EDITED);
    await userEvent.click(within(panel).getByRole("button", { name: "Save changes" }));
    expect(await within(panel).findByTestId("fix-proposed")).toHaveTextContent(EDITED);
    expect(within(panel).getByRole("checkbox", { name: /publishing exactly this text/ })).not.toBeChecked();
    expect(within(panel).getByRole("button", { name: "Approve and publish" })).toBeDisabled();
  });
});

describe("services fixes are never handled as description text (GMB-AUTOFIX P3 guard)", () => {
  it("an AI_PROPOSAL of another kind gets the Google steps, not the description panel", async () => {
    serve([action({ check_id: "SVC_001", fix: { mode: "AI_PROPOSAL", workflow: null,
      manual: { key: "SERVICES", url: "https://business.google.com/", steps: ["Open your profile."] },
      proposal: { kind: "SERVICE_ITEMS", sources: ["AI", "OWNER"] } } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(within(item).queryByRole("region", { name: "Fix with Sendlo" })).not.toBeInTheDocument();
    expect(within(item).getByRole("button", { name: "How to fix this on Google" })).toBeInTheDocument();
  });

  it("a SERVICE_ITEMS fix in the location's history is not shown or acted on as a description", async () => {
    fixes = [fix({ id: "svc-1", fix_kind: "SERVICE_ITEMS", values: null, proposed_value_hash: null })];
    serve();
    renderWithClient(<GmbWorkspace />);
    const panel = within(await card()).getByRole("region", { name: "Fix with Sendlo" });
    expect(await within(panel).findByRole("button", { name: /Draft with AI/ })).toBeInTheDocument();
    expect(within(panel).queryByRole("checkbox", { name: /publishing exactly this text/ })).not.toBeInTheDocument();
    expect(within(panel).queryByText(/Last draft/)).not.toBeInTheDocument();
  });
});
