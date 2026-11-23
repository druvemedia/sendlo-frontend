import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAccount,
  makeAudit,
  makeAuditFinding,
  makeAuditResult,
  makeDomainScore,
  makeExpiredLocation,
  makeLocation,
  makeRunningAudit,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { AUDIT_POLL_MS, rememberAudit, resetAuditMemory } from "@/lib/gmbAudit";
import { gmbDeepLinkHref } from "@/lib/gmbDeepLink";
import type { GmbAudit, GmbAuditFinding } from "@/types/gmb";

let search = "";
const replace = vi.fn((url: string) => {
  search = new URL(url, "http://x").search.slice(1);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const START = "account=acc-1&section=audit&location=loc-1";
const OPEN = `${START}&audit=aud-1`;
const seen: string[] = [];
const count = (prefix: string) => seen.filter((s) => s.startsWith(prefix)).length;

const FINDINGS: GmbAuditFinding[] = [
  makeAuditFinding(),
  makeAuditFinding({
    finding_id: "F-003",
    check_id: "PST_002",
    impact_area: "POSTS",
    severity: "MEDIUM",
    title: "Posted recently",
    current_state: "Does not meet: Posted recently",
    recommendation: "Publish a post at least every 7 days.",
    evidence: { detail: "Last live post was 47 days ago", values: { days_since_last_post: 47 } },
    sendlo_action: { key: "POST_CREATION", type: "SENDLO_AVAILABLE", feature: "post_generation", label: "Create a Google post with Sendlo" },
  }),
  makeAuditFinding({ finding_id: "F-002", check_id: "HRS_001", outcome: "PASS", severity: "MEDIUM", title: "Opening hours are set", current_state: "Meets: Opening hours are set" }),
];

function serve(over: { location?: ReturnType<typeof makeLocation>; audit?: GmbAudit | (() => GmbAudit | Response); findings?: GmbAuditFinding[] } = {}) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([over.location ?? makeLocation({ enabled: true })]))),
    // GMB-AUDIT-4: the start screen also shows this location's audit history (empty here).
    http.get(`${GMB_BASE}/gmb/audits`, () => HttpResponse.json(envelope([]))),
    // GMB-AUDIT-5: the start screen also shows the recurring-audit card (feature off, no schedule here).
    http.get(`${GMB_BASE}/gmb/audit-schedules/options`, () =>
      HttpResponse.json(envelope({ schedules_enabled: false, intervals: [], weekdays: [], uses_ai: false, max_schedules: 10 })),
    ),
    http.get(`${GMB_BASE}/gmb/locations/:id/audit-schedule`, () => HttpResponse.json(envelope(null))),
    http.get(`${GMB_BASE}/gmb/audits/:id`, () => {
      const a = typeof over.audit === "function" ? over.audit() : over.audit ?? makeAudit();
      return a instanceof Response ? a : HttpResponse.json(envelope(a));
    }),
    http.get(`${GMB_BASE}/gmb/audits/:id/findings`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      const items = (over.findings ?? FINDINGS).filter(
        (f) => (!q.get("outcome") || f.outcome === q.get("outcome")) && (!q.get("domain") || f.impact_area === q.get("domain")),
      );
      return HttpResponse.json(envelope({ audit_id: "aud-1", status: "PARTIAL", count: items.length, findings: items }));
    }),
  );
}

function servePost(respond: (body: unknown) => Response) {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${GMB_BASE}/gmb/audits`, async ({ request }) => {
      const body = await request.json();
      bodies.push(body);
      return respond(body);
    }),
  );
  return bodies;
}

const conflict = (code: string) => HttpResponse.json(errorEnvelope("conflict", [{ code, message: "internal text" }]), { status: 409 });

beforeEach(() => {
  replace.mockClear();
  seen.length = 0;
  search = START;
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetAuditMemory();
  setAuthenticated();
  server.events.on("request:start", ({ request }) => {
    const u = new URL(request.url);
    seen.push(`${request.method} ${u.pathname.replace("/api/v1/gmb", "")}${u.search}`);
  });
});
afterEach(() => server.events.removeAllListeners());

/* ---------------------------------------------------------------------------------- start */

describe("Deep audit — start", () => {
  it("is a workspace tab; choosing it sets ?section=audit", async () => {
    search = "account=acc-1";
    serve();
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Deep audit" }));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("section=audit"), { scroll: false });
  });

  it("asks for nothing but a click, sends only the location id, and opens the audit (202)", async () => {
    serve();
    const bodies = servePost(() => HttpResponse.json(envelope({ ...makeRunningAudit("QUEUED"), created: true }), { status: 202 }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("heading", { name: "GMB Deep Audit" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Start Deep Audit" }));
    await waitFor(() => expect(bodies).toEqual([{ location_id: "loc-1" }]));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("audit=aud-1"), { scroll: false }));
  });

  it("an already-running audit (created: false) is treated as success and opened", async () => {
    serve({ audit: makeRunningAudit("COLLECTING", { id: "aud-running" }) });
    servePost(() => HttpResponse.json(envelope({ ...makeRunningAudit("COLLECTING", { id: "aud-running" }), created: false }), { status: 202 }));
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Start Deep Audit" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringContaining("audit=aud-running"), { scroll: false }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("409 ACCOUNT_DISCONNECTED → reconnect copy and action", async () => {
    serve();
    servePost(() => conflict("ACCOUNT_DISCONNECTED"));
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Start Deep Audit" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your Google Business connection needs attention. Reconnect Google to continue.");
    expect(within(alert).getByRole("button", { name: "Reconnect Google" })).toBeInTheDocument();
    expect(alert).not.toHaveTextContent("internal text");
  });

  it("409 LOCATION_CONTENT_EXPIRED → reconnect-the-profile copy and Refresh locations", async () => {
    serve();
    servePost(() => conflict("LOCATION_CONTENT_EXPIRED"));
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Start Deep Audit" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This Google Business Profile needs to be reconnected before a new audit can run.");
    expect(within(alert).getByRole("button", { name: "Refresh locations" })).toBeInTheDocument();
  });

  it("404 → location unavailable copy", async () => {
    serve();
    servePost(() => HttpResponse.json(errorEnvelope("Google Business Profile location not found"), { status: 404 }));
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Start Deep Audit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This location isn't available on your account any more.");
  });

  it("429 → rate-limit copy and the button stays disabled (no repeated clicking)", async () => {
    serve();
    const bodies = servePost(() => HttpResponse.json(errorEnvelope("Too many requests"), { status: 429 }));
    renderWithClient(<GmbWorkspace />);
    const button = await screen.findByRole("button", { name: "Start Deep Audit" });
    await userEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("You've started too many audits recently. Please try again shortly.");
    expect(screen.getByRole("button", { name: "Start Deep Audit" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Start Deep Audit" }));
    expect(bodies).toHaveLength(1);
  });

  it("422 → an app-error message, never the raw validation text", async () => {
    serve();
    servePost(() =>
      HttpResponse.json(errorEnvelope("Validation failed", [{ field: "body.foo", message: "Extra inputs are not permitted" }]), { status: 422 }),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "Start Deep Audit" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Sendlo couldn't start the audit because of an app error.");
    expect(alert).not.toHaveTextContent("Extra inputs");
  });

  it("an expired location can't start an audit and shows the recovery action", async () => {
    serve({ location: makeExpiredLocation({ id: "loc-1" }) });
    const bodies = servePost(() => HttpResponse.json(envelope({}), { status: 202 }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("button", { name: "Start Deep Audit" })).toBeDisabled();
    expect(screen.getByText(/needs to be reconnected before a new audit can run/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh locations" })).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
  });

  it("a disconnected account shows the reconnect state", async () => {
    server.use(http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount({ connected: false })]))));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Your Google Business connection needs attention")).toBeInTheDocument();
  });
});

/* -------------------------------------------------------------------------------- polling */

describe("Deep audit — progress and polling", () => {
  it.each([
    ["QUEUED", "Audit queued"],
    ["COLLECTING", "Collecting Google data"],
    ["ANALYZING", "Analyzing profile"],
    ["AI_ANALYZING", "Running AI analysis"],
  ])("%s shows the step-based progress with %s in progress", async (status, label) => {
    search = OPEN;
    serve({ audit: makeRunningAudit(status) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("heading", { name: "Audit in progress" })).toBeInTheDocument();
    expect(screen.getByRole("listitem", { current: "step" })).toHaveTextContent(label);
    // No invented percentage anywhere.
    expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument();
  });

  it("polls through every stage, renders the result, and stops polling once terminal", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const sequence: GmbAudit[] = [
        makeRunningAudit("QUEUED"),
        makeRunningAudit("COLLECTING"),
        makeRunningAudit("ANALYZING"),
        makeRunningAudit("AI_ANALYZING"),
        makeAudit({ status: "PARTIAL" }),
      ];
      let gets = 0;
      search = OPEN;
      serve({ audit: () => sequence[Math.min(gets++, sequence.length - 1)] });
      renderWithClient(<GmbWorkspace />);
      expect(await screen.findByRole("heading", { name: "Audit in progress" })).toBeInTheDocument();
      for (const label of ["Collecting Google data", "Analyzing profile", "Running AI analysis"]) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(AUDIT_POLL_MS);
        });
        await waitFor(() => expect(screen.getByRole("listitem", { current: "step" })).toHaveTextContent(label));
      }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUDIT_POLL_MS);
      });
      expect(await screen.findByText("Some Google data wasn't available")).toBeInTheDocument();
      const after = gets;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUDIT_POLL_MS * 4);
      });
      expect(gets).toBe(after);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a failed poll keeps the progress on screen and says it is retrying", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let gets = 0;
      search = OPEN;
      serve({
        audit: () => (gets++ === 0 ? makeRunningAudit("COLLECTING") : (HttpResponse.json(errorEnvelope("boom"), { status: 503 }) as unknown as Response)),
      });
      renderWithClient(<GmbWorkspace />);
      expect(await screen.findByRole("heading", { name: "Audit in progress" })).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUDIT_POLL_MS);
      });
      expect(await screen.findByText(/Couldn't reach Sendlo to check progress/)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Audit in progress" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("FAILED shows user-safe copy for the reason and a recovery action — never the raw reason", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ status: "FAILED", failure_reason: "google_auth_failed", result: null, analysis: null, business: null }) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("The audit couldn't be completed")).toBeInTheDocument();
    expect(screen.getByText(/Google didn't accept Sendlo's access/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Reconnect Google" }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/google_auth_failed/)).not.toBeInTheDocument();
  });
});

/* -------------------------------------------------------------------------------- results */

describe("Deep audit — results", () => {
  it("normal score: overall, band, coverage, confidence, area rows and the disclaimer", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ status: "COMPLETED" }) });
    renderWithClient(<GmbWorkspace />);
    // GMB-AUDIT-UX-2: the health dial names the stored score and band; areas use the approved names.
    expect(await screen.findByRole("img", { name: "Profile health 68 out of 100, Needs attention" })).toBeInTheDocument();
    expect(screen.getAllByText("Needs attention").length).toBeGreaterThan(0);
    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(screen.getByText("Medium")).toBeInTheDocument();
    const areas = screen.getByRole("region", { name: "Area by area" });
    for (const label of ["Profile basics", "Categories", "Services", "Reviews", "Photos", "Posts", "What you do & where", "Customer actions"]) {
      expect(within(areas).getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(/does not measure where your business appears/i)).toBeInTheDocument();
    expect(screen.queryByText("Some Google data wasn't available")).not.toBeInTheDocument();
  });

  it("insufficient overall data shows 'No score', never a number", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ result: makeAuditResult({ overall_score: null, overall_band: "INSUFFICIENT_DATA", confidence: 0, confidence_label: "LOW" }) }) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("img", { name: "Profile health: not enough data to score" })).toBeInTheDocument();
    expect(screen.getByText("No score")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Profile health \d+ out of 100/ })).not.toBeInTheDocument();
  });

  it("Performance unavailable is 'no data', not zero", async () => {
    search = OPEN;
    serve();
    renderWithClient(<GmbWorkspace />);
    const row = await screen.findByRole("button", { name: /^Customer actions: no score yet\./ });
    expect(screen.queryByRole("button", { name: /^Customer actions: 0 out of 100/ })).not.toBeInTheDocument();
    expect(within(row).getByText("no data")).toBeInTheDocument();
  });

  it("a critical risk gate shows Action required, the cap at 40 and the capping check — in factual wording", async () => {
    search = OPEN;
    const result = makeAuditResult({ overall_score: 40, overall_band: "ACTION_REQUIRED", risk_gate: "CRITICAL", action_required: true });
    serve({
      audit: makeAudit({ status: "COMPLETED", result }),
      findings: [
        ...FINDINGS,
        makeAuditFinding({ finding_id: "F-110", check_id: "RSK_003", impact_area: "RISK", severity: "CRITICAL", outcome: "FAIL", title: "Profile is verified and under owner control", recommendation: "Complete verification." }),
      ],
    });
    renderWithClient(<GmbWorkspace />);
    const health = await screen.findByRole("region", { name: "Your profile health" });
    expect(within(health).getByText("Action required")).toBeInTheDocument();
    expect(within(health).getByRole("img", { name: /Capped at 40/ })).toBeInTheDocument();
    expect(await within(health).findByText(/“Is your profile verified and under your control\?”/)).toBeInTheDocument();
    expect(within(health).getByText(/Your score can't go above 40 until this is fixed/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/penali[sz]/i);
  });

  it("a high risk gate shows the cap at 70", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ result: makeAuditResult({ risk_gate: "HIGH" }) }) });
    renderWithClient(<GmbWorkspace />);
    const health = await screen.findByRole("region", { name: "Your profile health" });
    expect(within(health).getByText("Caps your health score — fix first.")).toBeInTheDocument();
    expect(within(health).getByText(/Your score can't go above 70/)).toBeInTheDocument();
  });

  it("top priorities join the narrative to the finding's evidence, area and details", async () => {
    search = OPEN;
    serve();
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Fix these first" });
    expect(within(section).getByText("Add a business description")).toBeInTheDocument(); // AI title, as written
    expect(within(section).getByText("Write a short description of your services.")).toBeInTheDocument();
    expect(await within(section).findByText("No description is set")).toBeInTheDocument();
    expect(within(section).getByText("Profile basics")).toBeInTheDocument();
    // The AI's reason and the confidence sit with the finding's details.
    await userEvent.click(within(section).getByRole("button", { name: /Details for Add a business description/ }));
    const findings = screen.getByRole("region", { name: "All findings" });
    expect(await within(findings).findByText("Customers read it to understand what you offer.")).toBeInTheDocument();
    expect(within(findings).getByText(/How sure we are: 100%/)).toBeInTheDocument();
  });

  it("without a narrative (evidence expired), priorities come from the findings in backend order", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ analysis: null, business: null, evidence_available: false, analysis_source: "AI" }) });
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Fix these first" });
    const items = await within(section).findAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Does your profile have a description?");
    expect(items[1]).toHaveTextContent("How recent your latest post is");
    expect(screen.getByText(/no longer available for this audit/)).toBeInTheDocument();
  });

  it("AI output is labelled as AI and kept apart from the factual audit", async () => {
    search = OPEN;
    serve();
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: /Written analysis/ });
    expect(screen.getAllByText(/Written by AI from this audit's findings/).length).toBeGreaterThan(0);
    expect(within(ai).getByText(/Friendly staff/)).toBeInTheDocument();
    // Strengths and the plan have their own sections and carry the AI badge.
    const well = screen.getByRole("region", { name: "Already working well" });
    expect(within(well).getByText("Your hours are complete.")).toBeInTheDocument();
    expect(within(well).getAllByText("(written by AI)").length).toBeGreaterThan(0);
    const steps = screen.getByRole("region", { name: "Your next step" });
    expect(within(steps).getAllByText("Add a description.").length).toBeGreaterThan(0); // week 1 first
    const weeks = within(steps).getAllByText(/^Week \d$/).map((n) => n.textContent);
    expect(weeks).toEqual(["Week 1", "Week 2"]);
    const action = within(ai).getByRole("link", { name: "Create a Google post with Sendlo" });
    expect(action.getAttribute("href")).toContain("section=posts");
    expect(within(ai).queryByText(/F-00\d/)).not.toBeInTheDocument();
  });

  it("deterministic fallback shows the evidence-based notice instead of looking broken", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ analysis_source: "TEMPLATE" }) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("heading", { name: "Summary" })).toBeInTheDocument();
    expect(screen.getByText("Summary built from the audit's checks (the AI analysis wasn't available).")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Written analysis/ })).not.toBeInTheDocument();
  });

  it("PARTIAL is a valid result: the limited-data notice, the missing sources, and the full report", async () => {
    search = OPEN;
    serve();
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("Some Google data wasn't available")).toBeInTheDocument();
    const notice = screen.getByText("Some Google data wasn't available").closest('[role="status"]') as HTMLElement;
    expect(within(notice).getByText("Customer actions on Google (views, calls, clicks, directions)")).toBeInTheDocument();
    expect(within(notice).getByText(/Google hasn't switched on customer-action data for Sendlo yet\./)).toBeInTheDocument();
    expect(screen.queryByText(/audit failed/i)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Area by area" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "All findings" })).toBeInTheDocument();
  });

  it("findings: one request for the full list, areas filter it in backend order, with every finding field", async () => {
    search = OPEN;
    serve();
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "All findings" });
    const nav = await within(section).findByRole("navigation", { name: "Areas" });
    // Everything to improve: both failed checks, in the order the API returned them.
    const rows = await within(section).findAllByText(/^(Does your profile have a description\?|How recent your latest post is)$/);
    expect(rows.map((r) => r.textContent)).toEqual(["Does your profile have a description?", "How recent your latest post is"]);

    await userEvent.click(within(nav).getByRole("button", { name: /^Posts/ }));
    expect(within(section).queryByText("Does your profile have a description?")).not.toBeInTheDocument();
    await userEvent.click(within(section).getByText("How recent your latest post is"));
    expect(within(section).getByText("Last live post was 47 days ago")).toBeInTheDocument();
    expect(within(section).getByText("Post something new, and keep posting on a regular schedule.")).toBeInTheDocument();
    expect(within(section).getByText(/From Your Google profile · Check: Posted recently \(PST_002\)/)).toBeInTheDocument();
    expect(within(section).getByText("days since last post: 47")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "Create a Google post with Sendlo" })).toBeInTheDocument();

    await userEvent.click(within(nav).getByRole("button", { name: /^Profile basics/ }));
    await userEvent.click(within(section).getByRole("button", { name: /Show the other 1 checks/ }));
    expect(within(section).getByText("Are your opening hours set?")).toBeInTheDocument();
    // Filtering never asked the server again (and never with filters).
    expect(count("GET /audits/aud-1/findings")).toBe(1);
    expect(seen.some((u) => u.includes("findings?"))).toBe(false);
  });

  it("a planned (SENDLO_FUTURE) action is shown as text, not a link", async () => {
    search = OPEN;
    serve({
      findings: [
        makeAuditFinding({ sendlo_action: { key: "GOOGLE_SERVICES_WRITE", type: "SENDLO_FUTURE", feature: "google_services_write", label: "Publish services to Google from Sendlo (planned)" } }),
      ],
    });
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "All findings" });
    await userEvent.click(await within(section).findByText("Does your profile have a description?"));
    expect(within(section).getByText("Planned: add services to Google from Sendlo").closest("a")).toBeNull();
  });

  it("a domain with insufficient data never shows a 0", async () => {
    search = OPEN;
    const result = makeAuditResult();
    result.domain_scores.PHOTOS = makeDomainScore("PHOTOS", { status: "INSUFFICIENT_DATA", score: null, coverage: 0.3 });
    serve({ audit: makeAudit({ result }) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("button", { name: /^Photos: no score yet\./ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Photos: 0 out of 100/ })).not.toBeInTheDocument();
  });
});

/* ----------------------------------------------------------------------------- navigation */

describe("Deep audit — navigation", () => {
  it("a reload while running recovers the audit from the URL (no new POST)", async () => {
    search = OPEN;
    serve({ audit: makeRunningAudit("ANALYZING") });
    const bodies = servePost(() => HttpResponse.json(envelope({}), { status: 202 }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("heading", { name: "Audit in progress" })).toBeInTheDocument();
    expect(count("GET /audits/aud-1")).toBeGreaterThan(0);
    expect(bodies).toHaveLength(0);
  });

  it("direct navigation to a finished audit shows the result", async () => {
    search = OPEN;
    serve();
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("region", { name: "Fix these first" })).toBeInTheDocument();
  });

  it("an audit link without ?location= keeps the audit while the location is canonicalised", async () => {
    search = "account=acc-1&section=audit&audit=aud-1";
    serve();
    renderWithClient(<GmbWorkspace />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringMatching(/location=loc-1.*audit=aud-1|audit=aud-1.*location=loc-1/), { scroll: false }));
  });

  it("an unknown or another user's audit (404) is 'not available', with no permission wording, and is not polled", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      search = OPEN;
      serve({ audit: () => HttpResponse.json(errorEnvelope("Audit not found"), { status: 404 }) as unknown as Response });
      renderWithClient(<GmbWorkspace />);
      expect(await screen.findByText("This audit isn't available")).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/permission|forbidden/i);
      const before = count("GET /audits/aud-1");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUDIT_POLL_MS * 3);
      });
      expect(count("GET /audits/aud-1")).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it("an audit of a different location is not shown under this one", async () => {
    search = OPEN;
    serve({ audit: makeAudit({ location_id: "loc-other" }) });
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("This audit is for a different location")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Top priorities" })).not.toBeInTheDocument();
  });

  it("coming back to the tab offers the audit opened earlier in this session", async () => {
    rememberAudit("loc-1", "aud-1");
    serve();
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(await screen.findByRole("button", { name: "View latest audit" }));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("audit=aud-1"), { scroll: false });
    expect(window.localStorage.getItem("aud-1")).toBeNull();
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("aud-1");
  });

  it("the deep link builds the workspace URL with the audit open", () => {
    expect(gmbDeepLinkHref({ account: "acc-1", section: "audit", location: "loc-1", audit: "aud-1" })).toBe(
      "/gmb?account=acc-1&section=audit&location=loc-1&audit=aud-1",
    );
  });
});
