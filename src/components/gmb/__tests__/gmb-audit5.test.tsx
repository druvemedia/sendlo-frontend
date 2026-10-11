import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, makeAccount, makeLocation, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { resetAuditMemory } from "@/lib/gmbAudit";
import { scheduleLocalText } from "@/lib/gmbActions";
import type { GmbAuditAction, GmbAuditSchedule, GmbAuditScheduleOptions } from "@/types/gmb";

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn((u: string) => { search = new URL(u, "http://x").search.slice(1); }), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const ACTIONS = "account=acc-1&section=actions&location=loc-1";
const AUDIT = "account=acc-1&section=audit&location=loc-1";

function action(over: Partial<GmbAuditAction> = {}): GmbAuditAction {
  return {
    id: "act-1", location_id: "loc-1", check_id: "PRF_001", severity: "HIGH", impact_area: "PROFILE", area: "PROFILE",
    title: "Add your business hours", recommendation: "Add regular opening hours.", sendlo_action: null, last_outcome: "FAIL",
    status: "OPEN", status_changed_at: null, completed_at: null, dismissed_at: null, dismiss_reason: null,
    verification: "PENDING", verified_at: null, verified_by_audit_id: null, first_detected_at: "2026-10-10T10:00:00+00:00",
    last_detected_at: "2026-10-10T10:00:00+00:00", times_detected: 1,
    source: { audit_id: "aud-9", finding_id: "F-001", audit_available: true, first_audit_id: "aud-9", first_finding_id: "F-001" },
    expires_at: "2026-11-09T10:00:00+00:00", version: 3, ...over,
  };
}

function schedule(over: Partial<GmbAuditSchedule> = {}): GmbAuditSchedule {
  return {
    id: "sch-1", location_id: "loc-1", status: "ACTIVE", paused_reason: null, interval_weeks: 1, weekday: "MON", local_time: "09:00",
    time_zone: "Asia/Kolkata", next_run_at: "2026-10-12T03:30:00+00:00", next_run_local: "2026-10-12T09:00", next_run_utc_offset: "+05:30",
    last_run_at: null, last_run_status: null, last_run_reason: null, last_audit_id: null, consecutive_failures: 0, runs_queued: 0,
    usage: { estimated_runs_per_month: 4.3, uses_ai: false }, schedules_enabled: true, paused_at: null, cancelled_at: null,
    created_at: "2026-10-11T00:00:00+00:00", updated_at: "2026-10-11T00:00:00+00:00", version: 1, ...over,
  };
}

const OPTIONS: GmbAuditScheduleOptions = {
  schedules_enabled: true,
  intervals: [
    { interval_weeks: 1, estimated_runs_per_month: 4.3 },
    { interval_weeks: 2, estimated_runs_per_month: 2.1 },
    { interval_weeks: 4, estimated_runs_per_month: 1.1 },
  ],
  weekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
  uses_ai: true,
  max_schedules: 10,
};

const listed = (items: GmbAuditAction[], total = items.length, page = 1) =>
  HttpResponse.json({ ...envelope(items), metadata: { request_id: "r", page, page_size: 10, total } });

const seen: string[] = [];
function base() {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
  );
}
function serveActions(list: (url: URL) => Response, summary = { open: 1, completed: 0, dismissed: 0, fixed: 0 }) {
  base();
  server.use(
    http.get(`${GMB_BASE}/gmb/actions`, ({ request }) => {
      const url = new URL(request.url);
      seen.push(url.search);
      return list(url);
    }),
    http.get(`${GMB_BASE}/gmb/actions/summary`, () => HttpResponse.json(envelope(summary))),
  );
}
function serveAuditStart(sched: GmbAuditSchedule | null, options: GmbAuditScheduleOptions = OPTIONS) {
  base();
  server.use(
    http.get(`${GMB_BASE}/gmb/audits`, () => HttpResponse.json(envelope([]))),
    http.get(`${GMB_BASE}/gmb/audit-schedules/options`, () => HttpResponse.json(envelope(options))),
    http.get(`${GMB_BASE}/gmb/locations/loc-1/audit-schedule`, () => HttpResponse.json(envelope(sched))),
  );
}

beforeEach(() => {
  seen.length = 0;
  resetAuditMemory();
  setAuthenticated();
});
afterEach(() => vi.restoreAllMocks());

describe("Action Center (GMB-AUDIT-5)", () => {
  it("lists actions with severity, owner status and an honest verification line; opens the source audit", async () => {
    search = ACTIONS;
    serveActions(() =>
      listed([
        action(),
        action({ id: "act-2", title: "Reply to reviews", status: "COMPLETED", verification: "STILL_DETECTED", times_detected: 2 }),
        action({ id: "act-3", title: "Add photos", status: "COMPLETED", verification: "PENDING",
                 source: { audit_id: null, finding_id: "F-003", audit_available: false, first_audit_id: null, first_finding_id: "F-003" } }),
      ]),
    );
    renderWithClient(<GmbWorkspace />);
    const region = await screen.findByRole("region", { name: "Action Center" });
    const items = await within(region).findAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("High");
    expect(items[0]).toHaveTextContent("To do");
    expect(items[1]).toHaveTextContent("You marked this done, but the latest audit still found it");
    expect(items[1]).toHaveTextContent("Found in 2 audits");
    expect(items[2]).toHaveTextContent("Not re-checked yet");
    expect(items[2]).toHaveTextContent("Source audit no longer available");
    expect(seen[0]).toContain("view=open");
    expect(seen[0]).toContain("location_id=loc-1");
    await userEvent.click(within(items[0]).getByRole("button", { name: /Open the audit that found/ }));
    expect(search).toContain("section=audit");
    expect(search).toContain("audit=aud-9");
    expect(search).toContain("location=loc-1");
  });

  it("Mark done sends the version the owner saw and confirms it isn't a fix yet", async () => {
    search = ACTIONS;
    let body: unknown;
    serveActions(() => listed([action()]));
    server.use(
      http.patch(`${GMB_BASE}/gmb/actions/act-1`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(action({ status: "COMPLETED", version: 4 })));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const item = (await screen.findAllByRole("listitem"))[0];
    await userEvent.click(within(item).getByRole("button", { name: "Mark done" }));
    expect(await within(item).findByRole("status")).toHaveTextContent("The next audit will check whether it's fixed");
    expect(body).toEqual({ status: "COMPLETED", expected_version: 3 });
  });

  it("Dismiss asks for confirmation and an optional reason", async () => {
    search = ACTIONS;
    let body: unknown;
    serveActions(() => listed([action()]));
    server.use(
      http.patch(`${GMB_BASE}/gmb/actions/act-1`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(action({ status: "DISMISSED" })));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const item = (await screen.findAllByRole("listitem"))[0];
    await userEvent.click(within(item).getByRole("button", { name: "Dismiss" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.selectOptions(within(dialog).getByRole("combobox"), "NOT_APPLICABLE");
    await userEvent.click(within(dialog).getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(body).toEqual({ status: "DISMISSED", dismiss_reason: "NOT_APPLICABLE", expected_version: 3 }));
  });

  it.each([
    [409, "VERSION_CONFLICT", /changed elsewhere/],
    [409, "ACTION_VERIFIED_FIXED", /already verified this as fixed/],
    [409, "INVALID_STATUS_TRANSITION", /isn't possible/],
    [404, "NOT_FOUND", /isn't available any more/],
  ])("a %s %s status error shows user-safe copy", async (status, code, copy) => {
    search = ACTIONS;
    serveActions(() => listed([action()]));
    server.use(
      http.patch(`${GMB_BASE}/gmb/actions/act-1`, () =>
        HttpResponse.json({ success: false, message: "raw server detail", data: null, errors: [{ code }] }, { status })),
    );
    renderWithClient(<GmbWorkspace />);
    const item = (await screen.findAllByRole("listitem"))[0];
    await userEvent.click(within(item).getByRole("button", { name: "Start" }));
    expect(await within(item).findByRole("alert")).toHaveTextContent(copy);
    expect(item).not.toHaveTextContent("raw server detail");
  });

  it("a verified-fixed action is read-only", async () => {
    search = ACTIONS;
    serveActions(() => listed([action({ verification: "VERIFIED_FIXED", verified_at: "2026-10-11T10:00:00+00:00" })]));
    renderWithClient(<GmbWorkspace />);
    const item = (await screen.findAllByRole("listitem"))[0];
    expect(item).toHaveTextContent("Verified fixed by a later audit");
    for (const name of ["Start", "Mark done", "Dismiss", "Reopen"]) {
      expect(within(item).queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("views, counts, empty states and pagination", async () => {
    search = ACTIONS;
    serveActions(
      (url) => (url.searchParams.get("view") === "open" ? listed([action()], 25, Number(url.searchParams.get("page"))) : listed([])),
      { open: 25, completed: 0, dismissed: 2, fixed: 0 },
    );
    renderWithClient(<GmbWorkspace />);
    const region = await screen.findByRole("region", { name: "Action Center" });
    expect(await within(region).findByText("Page 1 of 3")).toBeInTheDocument();
    await userEvent.click(within(region).getByRole("button", { name: /Next/ }));
    expect(await within(region).findByText("Page 2 of 3")).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: /To do/ })).toHaveTextContent("(25)");
    await userEvent.click(within(region).getByRole("button", { name: /Verified fixed/ }));
    expect(await within(region).findByText("Nothing verified yet")).toBeInTheDocument();
    expect(seen.some((s) => s.includes("view=fixed") && s.includes("page=1"))).toBe(true);
  });

  it("no actions at all points to the Deep audit; a load error offers a retry", async () => {
    search = ACTIONS;
    let calls = 0;
    serveActions(() => (++calls === 1 ? HttpResponse.json({ success: false, message: "x", data: null, errors: [] }, { status: 500 }) : listed([])),
      { open: 0, completed: 0, dismissed: 0, fixed: 0 });
    renderWithClient(<GmbWorkspace />);
    const region = await screen.findByRole("region", { name: "Action Center" });
    await userEvent.click(await within(region).findByRole("button", { name: /try again/i }));
    expect(await within(region).findByText("No actions yet")).toBeInTheDocument();
    await userEvent.click(within(region).getByRole("button", { name: "Go to Deep audit" }));
    expect(search).toContain("section=audit");
  });
});

describe("Recurring audits (GMB-AUDIT-5)", () => {
  it("says when recurring audits are not available", async () => {
    search = AUDIT;
    serveAuditStart(null, { ...OPTIONS, schedules_enabled: false });
    renderWithClient(<GmbWorkspace />);
    const card = await screen.findByRole("region", { name: "Recurring audits" });
    expect(await within(card).findByText(/aren't available yet/)).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: /Set up/ })).not.toBeInTheDocument();
  });

  it("creates a schedule with an explicit time zone and shows the usage before saving", async () => {
    search = AUDIT;
    let body: Record<string, unknown> | undefined;
    serveAuditStart(null);
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/audit-schedule`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(envelope(schedule({ interval_weeks: 2, weekday: "WED", usage: { estimated_runs_per_month: 2.1, uses_ai: true } })), { status: 201 });
      }),
    );
    renderWithClient(<GmbWorkspace />);
    const card = await screen.findByRole("region", { name: "Recurring audits" });
    await userEvent.click(await within(card).findByRole("button", { name: "Set up recurring audits" }));
    await userEvent.selectOptions(within(card).getByLabelText("How often"), "2");
    await userEvent.selectOptions(within(card).getByLabelText("Day"), "WED");
    expect(card).toHaveTextContent("About 2.1 audits a month for this location");
    expect(card).toHaveTextContent("uses AI to write the summary");
    await userEvent.click(within(card).getByRole("button", { name: "Turn on recurring audits" }));
    await waitFor(() => expect(body).toBeDefined());
    expect(body).toMatchObject({ interval_weeks: 2, weekday: "WED", local_time: "09:00" });
    expect(typeof body?.time_zone).toBe("string");
    expect(await within(card).findByText(/Every 2 weeks on Wednesday at 09:00/)).toBeInTheDocument();
  });

  it("an invalid time is caught before sending", async () => {
    search = AUDIT;
    const post = vi.fn();
    serveAuditStart(null);
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/audit-schedule`, () => { post(); return HttpResponse.json(envelope(schedule())); }));
    renderWithClient(<GmbWorkspace />);
    const card = await screen.findByRole("region", { name: "Recurring audits" });
    await userEvent.click(await within(card).findByRole("button", { name: "Set up recurring audits" }));
    await userEvent.clear(within(card).getByLabelText("Time"));
    await userEvent.click(within(card).getByRole("button", { name: "Turn on recurring audits" }));
    expect(await within(card).findByText("Enter a time as HH:MM.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("shows next run in the schedule's zone and the last run; pause and resume", async () => {
    search = AUDIT;
    serveAuditStart(schedule({ last_run_at: "2026-10-05T03:30:00+00:00", last_run_status: "FAILED", last_run_reason: "no_google_data",
                               consecutive_failures: 1, last_audit_id: "aud-7" }));
    server.use(
      http.post(`${GMB_BASE}/gmb/audit-schedules/sch-1/pause`, () =>
        HttpResponse.json(envelope(schedule({ status: "PAUSED", paused_reason: "OWNER", next_run_at: null, next_run_local: null })))),
      http.post(`${GMB_BASE}/gmb/audit-schedules/sch-1/resume`, () => HttpResponse.json(envelope(schedule({ last_audit_id: "aud-7" })))),
    );
    renderWithClient(<GmbWorkspace />);
    const card = await screen.findByRole("region", { name: "Recurring audits" });
    expect(await within(card).findByText(/Mon, 12 Oct 2026, 09:00 \(Asia\/Kolkata\)/)).toBeInTheDocument();
    expect(card).toHaveTextContent("Couldn't complete — Google returned no usable data");
    expect(card).toHaveTextContent("1 scheduled audit in a row couldn't finish");
    await userEvent.click(within(card).getByRole("button", { name: /Pause/ }));
    expect(await within(card).findByText("Paused by you.")).toBeInTheDocument();
    expect(within(card).getByRole("status")).toHaveTextContent("Recurring audits paused.");
    expect(card).toHaveTextContent("Not scheduled while paused");
    await userEvent.click(within(card).getByRole("button", { name: /Resume/ }));
    expect(await within(card).findByRole("button", { name: /Pause/ })).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "Open last scheduled audit" }));
    expect(search).toContain("audit=aud-7");
  });

  it("turning off asks first, then returns to set-up", async () => {
    search = AUDIT;
    const del = vi.fn();
    serveAuditStart(schedule());
    server.use(http.delete(`${GMB_BASE}/gmb/audit-schedules/sch-1`, () => { del(); return HttpResponse.json(envelope(schedule({ status: "CANCELLED" }))); }));
    renderWithClient(<GmbWorkspace />);
    const card = await screen.findByRole("region", { name: "Recurring audits" });
    await userEvent.click(await within(card).findByRole("button", { name: "Turn off" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("An audit that is already running finishes");
    await userEvent.click(within(dialog).getByRole("button", { name: "Turn off" }));
    expect(await within(card).findByRole("button", { name: "Set up recurring audits" })).toBeInTheDocument();
    expect(del).toHaveBeenCalledTimes(1);
  });

  it("an auto-paused schedule explains why, and a disconnected resume offers Reconnect", async () => {
    search = AUDIT;
    serveAuditStart(schedule({ status: "PAUSED", paused_reason: "ACCOUNT_DISCONNECTED", next_run_at: null, next_run_local: null }));
    server.use(
      http.post(`${GMB_BASE}/gmb/audit-schedules/sch-1/resume`, () =>
        HttpResponse.json({ success: false, message: "raw", data: null, errors: [{ code: "ACCOUNT_DISCONNECTED" }] }, { status: 409 })),
    );
    renderWithClient(<GmbWorkspace />);
    const card = await screen.findByRole("region", { name: "Recurring audits" });
    expect(await within(card).findByText(/isn't connected. Reconnect Google, then resume/)).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: /Resume/ }));
    const alert = await within(card).findByRole("alert");
    expect(alert).toHaveTextContent("Reconnect Google first");
    expect(within(alert).getByRole("button", { name: "Reconnect Google" })).toBeInTheDocument();
    expect(card).not.toHaveTextContent("raw");
  });

  it("scheduled runs are labelled in the audit history", async () => {
    search = AUDIT;
    serveAuditStart(null);
    server.use(
      http.get(`${GMB_BASE}/gmb/audits`, () =>
        HttpResponse.json({
          ...envelope([{ id: "aud-1", location_id: "loc-1", location_name: "Acme", location_name_available: true, status: "COMPLETED",
            is_terminal: true, failure_reason: null, created_at: "2026-10-10T10:00:00+00:00", completed_at: "2026-10-10T10:01:00+00:00",
            overall_score: 70, overall_band: "GOOD", risk_gate: "NONE", coverage_pct: 90, confidence_label: "HIGH", analysis_source: "TEMPLATE",
            triggered_by: "SCHEDULE", evidence_available: true, report_available: true, result_expires_at: "2026-11-09T10:01:00+00:00" }]),
          metadata: { request_id: "r", page: 1, page_size: 10, total: 1 },
        })),
    );
    renderWithClient(<GmbWorkspace />);
    const history = await screen.findByRole("region", { name: "Audit history" });
    expect(await within(history).findByText("Scheduled")).toBeInTheDocument();
  });

  it("formats the schedule's local time without re-interpreting it in the browser's zone", () => {
    expect(scheduleLocalText("2026-03-29T02:30", "Europe/London")).toBe("Sun, 29 Mar 2026, 02:30 (Europe/London)");
    expect(scheduleLocalText(null, "UTC")).toBeNull();
  });
});
