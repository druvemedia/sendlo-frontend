import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  AUDIT2_FINDINGS,
  GMB_BASE,
  envelope,
  makeAccount,
  makeAudit,
  makeAudit2,
  makeAuditFinding,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { formatMonthRange, formatPeriod, performanceTrendTiles, resetAuditMemory } from "@/lib/gmbAudit";
import type { GmbAudit, GmbAuditFinding } from "@/types/gmb";

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));
// The chart is a dynamically imported recharts module; jsdom has no layout, so stand it in with a marker.
vi.mock("next/dynamic", () => ({
  default: () =>
    function Chart({ series }: { series: Array<{ label: string }> }) {
      return <div data-testid="perf-chart">{series.map((s) => s.label).join(",")}</div>;
    },
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const OPEN = "account=acc-1&section=audit&location=loc-1&audit=aud-1";

function serve(audit: GmbAudit, findings: GmbAuditFinding[]) {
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
  search = OPEN;
  resetAuditMemory();
  setAuthenticated();
});

describe("Deep audit — AUDIT-2 sections", () => {
  it("an AUDIT-1 result (no AUDIT-2 fields or checks) renders exactly as before", async () => {
    const legacy = makeAudit();
    delete (legacy as Partial<GmbAudit>).performance;
    delete (legacy as Partial<GmbAudit>).search_keywords;
    serve(legacy, [makeAuditFinding()]);
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("region", { name: "Fix these first" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Customer actions on Google" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Search terms" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Verification and booking links" })).not.toBeInTheDocument();
  });

  it("performance: trend tiles with periods, a skipped un-computable trend, and charts", async () => {
    serve(makeAudit2(), AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Customer actions on Google" });
    expect(await within(section).findByText("1,200")).toBeInTheDocument();
    expect(within(section).getByText(/Down 30%/)).toBeInTheDocument();
    expect(within(section).getByText(/About the same/)).toBeInTheDocument();
    expect(within(section).queryByText("Website clicks", { selector: "p" })).not.toBeInTheDocument(); // UNKNOWN trend
    expect(within(section).getByText(/not your position in search results/)).toBeInTheDocument();
    expect(within(section).getByText(/observations, not a diagnosis/)).toBeInTheDocument();
    expect(within(section).getAllByTestId("perf-chart").map((c) => c.textContent)).toEqual([
      "Search,Maps",
      "Calls,Website clicks,Direction requests",
    ]);
    expect(within(section).getByText(/data through/)).toBeInTheDocument();
  });

  it("performance table view shows a missing week as 'No data', never 0", async () => {
    serve(makeAudit2(), AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Customer actions on Google" });
    await userEvent.click(within(section).getByRole("button", { name: "Show data table" }));
    const table = within(section).getByRole("table", { name: "Weekly performance" });
    const rows = within(table).getAllByRole("row");
    expect(rows[rows.length - 1]).toHaveTextContent("No data");
    expect(rows[rows.length - 1]).not.toHaveTextContent(/\b0\b/);
  });

  it("search terms: month range, thresholded counts, both periods and a filter", async () => {
    serve(makeAudit2(), AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Search terms" });
    expect(within(section).getByText(/These are not search positions/)).toBeInTheDocument();
    expect(within(section).getByText("Fewer than 15 — Google doesn't share the exact number")).toBeInTheDocument();
    expect(within(section).getByText("Top 3 of 312+ terms")).toBeInTheDocument();
    const row = within(section).getByRole("row", { name: /hair salon vashi/ });
    expect(row).toHaveTextContent("120");
    expect(row).toHaveTextContent("80");
    await userEvent.type(within(section).getByLabelText("Filter search terms"), "keratin");
    expect(within(section).queryByText("hair salon vashi")).not.toBeInTheDocument();
    expect(within(section).getByText("keratin treatment")).toBeInTheDocument();
  });

  it("verification & booking links restate Google's state and the missing actions", async () => {
    serve(makeAudit2(), AUDIT2_FINDINGS);
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Verification and booking links" });
    expect(within(section).getByText("Verified and under owner control")).toBeInTheDocument();
    expect(within(section).getByText(/latest: COMPLETED by SMS/)).toBeInTheDocument();
    expect(within(section).getByText("appointment booking")).toBeInTheDocument();
    expect(within(section).getByText(/never changes them or opens your links/)).toBeInTheDocument();
  });

  it("expired evidence hides the Google data sections but keeps the result", async () => {
    serve(makeAudit2({ performance: null, search_keywords: null, evidence_available: false, analysis: null, business: null }),
      AUDIT2_FINDINGS.map((f) => ({ ...f, evidence: null })));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("region", { name: "Fix these first" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Customer actions on Google" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Search terms" })).not.toBeInTheDocument();
  });
});

describe("AUDIT-2 helpers", () => {
  it("trend tiles come only from OBSERVED findings with both numbers", () => {
    const tiles = performanceTrendTiles(AUDIT2_FINDINGS);
    expect(tiles.map((t) => t.key)).toEqual(["PER_001", "PER_003"]);
    expect(tiles[0]).toMatchObject({ current: 1200, previous: 1714, changePct: -30, direction: "down" });
  });

  it("formats periods and month ranges", () => {
    expect(formatPeriod({ from: "2026-09-10", to: "2026-10-07" })).toMatch(/Sep 10 – Oct 7, 2026/);
    expect(formatMonthRange({ from_month: "2026-07", to_month: "2026-09" })).toMatch(/Jul – Sep 2026/);
    expect(formatMonthRange({ from_month: "2026-09", to_month: "2026-09" })).toMatch(/Sep 2026/);
    expect(formatPeriod(null)).toBeNull();
  });
});
