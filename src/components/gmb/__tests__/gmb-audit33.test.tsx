import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within } from "@testing-library/react";
import { server } from "../../../../test/msw/server";
import {
  AUDIT2_FINDINGS,
  GMB_BASE,
  envelope,
  makeAccount,
  makeAudit,
  makeAudit2,
  makeAuditAnalysis,
  makeAuditFinding,
  makeAuditResult,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { resetAuditMemory } from "@/lib/gmbAudit";
import type { GmbAudit, GmbAuditFinding } from "@/types/gmb";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams("account=acc-1&section=audit&location=loc-1&audit=aud-1"),
}));
vi.mock("next/dynamic", () => ({
  default: () =>
    function Chart() {
      return <div data-testid="perf-chart" />;
    },
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const CAPS = /Caps your health score/;

function serve(audit: GmbAudit | (() => Response), findings: GmbAuditFinding[] = [makeAuditFinding()]) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/audits/:id`, () => (typeof audit === "function" ? audit() : HttpResponse.json(envelope(audit)))),
    http.get(`${GMB_BASE}/gmb/audits/:id/findings`, () =>
      HttpResponse.json(envelope({ audit_id: "aud-1", status: "COMPLETED", count: findings.length, findings })),
    ),
  );
}

/** Druve-like: a failed HIGH risk (Google changed the phone number) caps the score at 70. */
const RISK = makeAuditFinding({
  finding_id: "F-RSK", check_id: "RSK_005", impact_area: "RISK", severity: "HIGH", outcome: "FAIL",
  title: "Google changed your phone number", recommendation: "Review the change Google made to your phone number.",
  evidence: { detail: "Google updated: phoneNumbers", values: {} },
});
const SVC = makeAuditFinding({
  finding_id: "F-SVC", check_id: "SVC_004", impact_area: "SERVICES", severity: "MEDIUM", title: "Services have descriptions",
  sendlo_action: { key: "SERVICES", type: "SENDLO_AVAILABLE", feature: "services", label: "Add service details in Sendlo" },
});
const capped = makeAuditResult({ risk_gate: "HIGH", overall_score: 59 });

function audit32(overPriorities?: GmbAudit["analysis"]) {
  const base = makeAuditAnalysis();
  return makeAudit({
    status: "COMPLETED",
    result: capped,
    analysis: overPriorities ?? {
      ...base,
      top_priorities: [
        { priority: 1, title: RISK.title, why_it_matters: "Google updated: phoneNumbers", recommended_action: RISK.recommendation,
          finding_ids: ["F-RSK"], deterministic: true, confidence: 1, sendlo_can_assist: false, owner_action_required: true,
          evidence: ["Google updated: phoneNumbers"] },
        { priority: 2, title: "Describe your services", why_it_matters: "Customers compare services.",
          recommended_action: "Add a description to each service.", finding_ids: ["F-SVC"], confidence: 0.64,
          sendlo_can_assist: true, owner_action_required: false, evidence: ["3 of 8 services have a description"] },
      ],
    },
  });
}

beforeEach(() => {
  resetAuditMemory();
  setAuthenticated();
});

describe("Deep audit — risk-first priorities (GMB-AUDIT-3)", () => {
  it("the score-capping risk is priority 1, marked as capping the score, and the banner points to it", async () => {
    serve(audit32(), [RISK, SVC]);
    renderWithClient(<GmbWorkspace />);
    const priorities = await screen.findByRole("region", { name: "Fix these first" });
    expect(await within(priorities).findByText(CAPS)).toBeInTheDocument(); // findings load after the audit
    const cards = within(priorities).getAllByRole("listitem");
    // A backend-inserted (deterministic) risk card shows the approved copy of its check.
    expect(within(cards[0]).getByText("Have you reviewed the changes Google made to your profile?")).toBeInTheDocument();
    expect(within(cards[0]).getByText(CAPS)).toBeInTheDocument(); // text, not color alone
    expect(within(cards[1]).queryByText(CAPS)).not.toBeInTheDocument();
    expect(screen.getByText(/Your score can't go above 70 until this is fixed/)).toBeInTheDocument();
    expect(screen.getByText(/It's step 1 below\./)).toBeInTheDocument();
  });

  it("priority fields: confidence, evidence and who acts — owner vs Sendlo kept apart", async () => {
    serve(audit32(), [RISK, SVC]);
    renderWithClient(<GmbWorkspace />);
    const priorities = await screen.findByRole("region", { name: "Fix these first" });
    expect(within(priorities).getByText(/1 needs action from you outside Sendlo .* 1 Sendlo can help with/)).toBeInTheDocument();
    const [risk, svc] = within(priorities).getAllByRole("listitem");
    expect(within(risk).getByText("You do this yourself (outside Sendlo)")).toBeInTheDocument();
    expect(within(risk).queryByText("Sendlo can help")).not.toBeInTheDocument();
    expect(within(svc).getByText("Sendlo can help")).toBeInTheDocument();
    expect(within(svc).getByText("How sure we are: 64%")).toBeInTheDocument(); // the priority's own, not the finding's 100%
    expect(within(svc).getByText(/3 of 8 services have a description/)).toBeInTheDocument();
  });

  it("backend order is kept — an older answer with the risk second is not re-sorted, and no 'listed first' claim", async () => {
    const base = makeAuditAnalysis();
    serve(audit32({
      ...base,
      top_priorities: [
        { priority: 1, title: "Describe your services", why_it_matters: "x", recommended_action: "y", finding_ids: ["F-SVC"] },
        { priority: 2, title: RISK.title, why_it_matters: "z", recommended_action: RISK.recommendation, finding_ids: ["F-RSK"] },
      ],
    }), [RISK, SVC]);
    renderWithClient(<GmbWorkspace />);
    const priorities = await screen.findByRole("region", { name: "Fix these first" });
    await within(priorities).findByText(CAPS);
    const cards = within(priorities).getAllByRole("listitem");
    expect(within(cards[0]).getByText("Describe your services")).toBeInTheDocument();
    expect(within(cards[1]).getByText(CAPS)).toBeInTheDocument();
    expect(screen.getByText(/Your score can't go above 70 until this is fixed/)).toBeInTheDocument();
    expect(screen.queryByText(/It's step 1 below/)).not.toBeInTheDocument();
  });

  it("an older audit without priority fields shows the finding's confidence and no who-acts chips", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const priorities = await screen.findByRole("region", { name: "Fix these first" });
    expect(await within(priorities).findByText("How sure we are: 100%")).toBeInTheDocument();
    expect(within(priorities).queryByText(/needs? action from you/)).not.toBeInTheDocument();
    expect(within(priorities).queryByText("Sendlo can help")).not.toBeInTheDocument();
    expect(within(priorities).queryByText(CAPS)).not.toBeInTheDocument();
  });

  it("no risk gate → no capping label even for a failed risk check", async () => {
    serve(audit32(), [RISK, SVC]);
    server.use(http.get(`${GMB_BASE}/gmb/audits/:id`, () => HttpResponse.json(envelope({ ...audit32(), result: makeAuditResult({ risk_gate: "NONE" }) }))));
    renderWithClient(<GmbWorkspace />);
    const priorities = await screen.findByRole("region", { name: "Fix these first" });
    expect(within(priorities).queryByText(CAPS)).not.toBeInTheDocument();
  });
});

describe("Deep audit — data availability states", () => {
  it("truncated reviews say only the most recent were read (a COMPLETED audit)", async () => {
    const result = makeAuditResult();
    result.source_status.REVIEWS = { state: "TRUNCATED", reason: "page_cap_reached", fetched_at: "2026-10-10T10:00:00+00:00" };
    serve(makeAudit({ status: "COMPLETED", result }));
    renderWithClient(<GmbWorkspace />);
    const sources = await screen.findByRole("region", { name: "What we checked" });
    expect(within(sources).getByText(/Partly read — We read only the most recent ones\./)).toBeInTheDocument();
    expect(screen.queryByText("Audit completed with limited data.")).not.toBeInTheDocument();
  });

  it("Performance not collected on an AUDIT-2 response is explained as missing data, never zero", async () => {
    const result = makeAuditResult();
    result.source_status.PERFORMANCE = { state: "FAILED", reason: "rate_limited", fetched_at: null };
    serve(makeAudit({ result, performance: null, search_keywords: null }));
    renderWithClient(<GmbWorkspace />);
    const perf = await screen.findByRole("region", { name: "Customer actions on Google" });
    expect(within(perf).getByText(/weren't collected for this audit \(couldn't read — Google was limiting how much we could read/)).toBeInTheDocument();
    expect(within(perf).getByText(/missing data, not zero activity/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Search terms" })).not.toBeInTheDocument();
  });

  it("an empty search-term result is said to be empty, not missing", async () => {
    const a = makeAudit2();
    serve({ ...a, search_keywords: { ...a.search_keywords!, current: { ...a.search_keywords!.current, top: [], terms_reported: 0, more_terms_not_collected: false } } },
      AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const terms = await screen.findByRole("region", { name: "Search terms" });
    expect(within(terms).getByText(/Google returned no search terms for this profile for Jul – Sep 2026/)).toBeInTheDocument();
    expect(within(terms).getByText(/empty result, not missing data/)).toBeInTheDocument();
  });

  it("every term below Google's threshold: no count is guessed", async () => {
    const a = makeAudit2();
    const hidden = ["salon near me", "unisex salon", "hair spa", "facial"].map((keyword) => ({ keyword, impressions: null, below_threshold: true, threshold: 15 }));
    serve({ ...a, search_keywords: { ...a.search_keywords!, previous: null, current: { ...a.search_keywords!.current, top: hidden, terms_reported: 4, more_terms_not_collected: false } } },
      AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const terms = await screen.findByRole("region", { name: "Search terms" });
    expect(within(terms).getAllByText("Fewer than 15 — Google doesn't share the exact number")).toHaveLength(4);
    // The only number in any row is Google's own threshold, shown as a bound.
    for (const row of within(terms).getAllByRole("row").slice(1)) expect((row.textContent ?? "").replace(/Fewer than 15/g, "")).not.toMatch(/\d/);
  });
});

describe("Deep audit — load errors", () => {
  it("a 403 loading an audit shows a retryable error, not a blank page", async () => {
    serve(() => HttpResponse.json({ success: false, message: "Forbidden", data: null, errors: [{ code: "FORBIDDEN" }] }, { status: 403 }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("button", { name: /try again|retry/i })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Fix these first" })).not.toBeInTheDocument();
  });

  it("a 500 loading an audit shows a retryable error", async () => {
    serve(() => HttpResponse.json({ success: false, message: "boom", data: null, errors: [] }, { status: 500 }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("button", { name: /try again|retry/i })).toBeInTheDocument();
    expect(screen.queryByText("boom")).not.toBeInTheDocument();
  });
});
