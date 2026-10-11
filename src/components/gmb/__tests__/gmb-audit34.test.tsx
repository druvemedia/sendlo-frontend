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
  makeAuditFinding,
  makeAuditResult,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { resetAuditMemory } from "@/lib/gmbAudit";
import { searchTermsPeriodText } from "@/components/gmb/audit-sections";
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

function serve(audit: GmbAudit, findings: GmbAuditFinding[] = [makeAuditFinding()]) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/audits/:id`, () => HttpResponse.json(envelope(audit))),
    http.get(`${GMB_BASE}/gmb/audits/:id/findings`, () =>
      HttpResponse.json(envelope({ audit_id: "aud-1", status: audit.status, count: findings.length, findings })),
    ),
  );
}

beforeEach(() => {
  resetAuditMemory();
  setAuthenticated();
});

describe("Search terms — period totals, not monthly values (GMB-AUDIT-3.4)", () => {
  it("the explanation describes a three-month total and the real comparison period", async () => {
    serve(makeAudit2(), AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Search terms" });
    expect(
      within(section).getByText(/Figures are totals for Jul – Sep 2026, adding up each month's unique viewers\. Compared with Apr – Jun 2026\./),
    ).toBeInTheDocument();
    expect(within(section).getByText(/These are not search positions/)).toBeInTheDocument();
    expect(section).not.toHaveTextContent(/monthly totals/i);
    expect(section).not.toHaveTextContent(/\brank(ing)?s?\b/i);
  });

  it("hidden counts stay 'Fewer than N' and a term missing earlier is 'Not in top list', never 0", async () => {
    serve(makeAudit2(), AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Search terms" });
    expect(within(section).getByText("Fewer than 15")).toBeInTheDocument();
    const keratin = within(section).getByRole("row", { name: /keratin treatment/ });
    expect(keratin).toHaveTextContent("Not in top list");
    expect(keratin).not.toHaveTextContent(/\b0\b/);
  });

  it("the period text is derived from the data, with or without a comparison period", () => {
    expect(searchTermsPeriodText("Oct – Dec 2026", null)).toBe("Figures are totals for Oct – Dec 2026, adding up each month's unique viewers.");
    expect(searchTermsPeriodText(null, null)).toMatch(/totals for the period/);
    expect(searchTermsPeriodText("Jul – Sep 2026", "Apr – Jun 2026")).toMatch(/Compared with Apr – Jun 2026\.$/);
  });
});

describe("Performance score vs trends", () => {
  it("a 100 Performance score next to a falling trend says trends aren't scored, and never claims improvement", async () => {
    const result = makeAuditResult();
    result.domain_scores.PERFORMANCE = { domain: "PERFORMANCE", label: "Performance", weight: 15, status: "SCORED", score: 100,
      coverage: 1, confidence: 1, counts: { PASS: 3, PARTIAL: 0, FAIL: 0, UNKNOWN: 0, NA: 1, OBSERVED: 8 } };
    result.source_status.PERFORMANCE = { state: "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" };
    serve(makeAudit2({ result }), AUDIT2_FINDINGS); // PER_001 is down 30%
    renderWithClient(<GmbWorkspace />);
    const domains = await screen.findByRole("region", { name: "Scores by area" });
    const perf = within(domains).getByText("Performance").closest("li") as HTMLElement;
    expect(within(perf).getByText(/Scores whether customers call, click through to your website and ask for directions/)).toBeInTheDocument();
    expect(within(perf).getByText(/aren't scored/)).toBeInTheDocument();
    const section = screen.getByRole("region", { name: "Performance on Google" });
    expect(await within(section).findByText(/Down 30%/)).toBeInTheDocument(); // tiles come from findings (loaded after)
    expect(within(section).getByText(/not part of the Performance score/)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/performance (has )?improved/i);
  });
});

describe("Coverage vs data collected", () => {
  it("100% coverage with partly read reviews explains both", async () => {
    const result = makeAuditResult({ coverage_pct: 100 });
    result.source_status.REVIEWS = { state: "TRUNCATED", reason: "page_cap_reached", fetched_at: "2026-10-10T10:00:00+00:00" };
    serve(makeAudit({ status: "COMPLETED", result }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("100%")).toBeInTheDocument();
    expect(screen.getByText(/Coverage is the share of checks that could be evaluated .* not the share of your Google data that was read/)).toBeInTheDocument();
    expect(screen.getByText("Partly read: Reviews")).toBeInTheDocument();
    expect(screen.getByText(/not every item was read; see Data collected/)).toBeInTheDocument();
    const sources = screen.getByRole("region", { name: "Data collected" });
    expect(within(sources).getByText(/Partly collected — Only the most recent items were read\./)).toBeInTheDocument();
  });

  it("an older response with every source complete shows the definition but no partial note", async () => {
    serve(makeAudit({ status: "COMPLETED" }));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText(/Coverage is the share of checks that could be evaluated/)).toBeInTheDocument();
    expect(screen.queryByText(/Partly read:/)).not.toBeInTheDocument();
  });

  it("missing coverage is a dash, never 0%", async () => {
    serve(makeAudit({ result: makeAuditResult({ coverage_pct: null, overall_score: null }) }));
    renderWithClient(<GmbWorkspace />);
    const overall = await screen.findByRole("region", { name: "Overall health" });
    expect(within(overall).queryByText("0%")).not.toBeInTheDocument();
    expect(within(overall).getAllByText("—").length).toBeGreaterThan(0);
  });
});
