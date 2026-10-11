import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  makeAccount,
  makeAudit,
  makeAuditFinding,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { resetAuditMemory } from "@/lib/gmbAudit";
import { auditReportFilename } from "@/hooks/gmb/useGmbAudit";
import type { GmbAuditHistoryItem } from "@/types/gmb";

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn((u: string) => { search = new URL(u, "http://x").search.slice(1); }), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const START = "account=acc-1&section=audit&location=loc-1";

function item(over: Partial<GmbAuditHistoryItem> = {}): GmbAuditHistoryItem {
  return {
    id: "aud-h1", location_id: "loc-1", location_name: "Acme Coffee", location_name_available: true, status: "COMPLETED",
    is_terminal: true, failure_reason: null, created_at: "2026-10-10T10:00:00+00:00", completed_at: "2026-10-10T10:00:40+00:00",
    overall_score: 72, overall_band: "GOOD", risk_gate: "NONE", coverage_pct: 91, confidence_label: "HIGH",
    analysis_source: "AI", evidence_available: true, report_available: true, result_expires_at: "2026-11-09T10:00:40+00:00",
    ...over,
  };
}

const seen: string[] = [];
function serve(history: (url: URL) => Response) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/audits`, ({ request }) => {
      const url = new URL(request.url);
      seen.push(url.search);
      return history(url);
    }),
    // GMB-AUDIT-5: the start screen also shows the recurring-audit card (feature off, no schedule here).
    http.get(`${GMB_BASE}/gmb/audit-schedules/options`, () =>
      HttpResponse.json(envelope({ schedules_enabled: false, intervals: [], weekdays: [], uses_ai: false, max_schedules: 10 })),
    ),
    http.get(`${GMB_BASE}/gmb/locations/:id/audit-schedule`, () => HttpResponse.json(envelope(null))),
    http.get(`${GMB_BASE}/gmb/audits/:id`, () => HttpResponse.json(envelope(makeAudit({ status: "COMPLETED" })))),
    http.get(`${GMB_BASE}/gmb/audits/:id/findings`, () =>
      HttpResponse.json(envelope({ audit_id: "aud-1", status: "COMPLETED", count: 1, findings: [makeAuditFinding()] })),
    ),
  );
}
const page = (items: GmbAuditHistoryItem[], total = items.length, p = 1) =>
  HttpResponse.json({ ...envelope(items), metadata: { request_id: "r", page: p, page_size: 10, total } });

beforeEach(() => {
  search = START;
  seen.length = 0;
  resetAuditMemory();
  setAuthenticated();
});
afterEach(() => vi.restoreAllMocks());

describe("Deep audit — history (GMB-AUDIT-4)", () => {
  it("lists this location's audits with stored scores, and labels what is missing instead of showing 0", async () => {
    serve(() => page([
      item(),
      item({ id: "aud-h2", status: "PARTIAL", overall_score: null, overall_band: null, location_name: null, location_name_available: false }),
      item({ id: "aud-h3", status: "FAILED", overall_score: null, report_available: false, failure_reason: "no_google_data" }),
      item({ id: "aud-h4", status: "COLLECTING", is_terminal: false, overall_score: null, report_available: false }),
      item({ id: "aud-h5", risk_gate: "HIGH", overall_score: 59, overall_band: "NEEDS_ATTENTION" }),
    ]));
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Audit history" });
    const rows = await within(section).findAllByRole("listitem");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent("72/100 · Good");
    expect(rows[1]).toHaveTextContent("Insufficient data");
    expect(rows[1]).toHaveTextContent("name no longer available");
    expect(rows[1]).not.toHaveTextContent(/\b0\/100/);
    expect(rows[2]).toHaveTextContent("No result");
    expect(rows[3]).toHaveTextContent("In progress");
    expect(rows[4]).toHaveTextContent("score capped by a risk");
    // A PDF is offered only for finished audits with a stored result.
    expect(within(rows[0]).getByRole("button", { name: /Download PDF report/ })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: /Download PDF report/ })).toBeInTheDocument();
    expect(within(rows[2]).queryByRole("button", { name: /Download PDF report/ })).not.toBeInTheDocument();
    expect(within(rows[3]).queryByRole("button", { name: /Download PDF report/ })).not.toBeInTheDocument();
    expect(seen[0]).toContain("location_id=loc-1");
    // The list uses the device's time zone; the PDF uses UTC — said explicitly so the two never look inconsistent.
    expect(section).toHaveTextContent("PDF reports show UTC");
  });

  it("empty and filtered-empty states", async () => {
    serve(() => page([]));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByText("No audits yet")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Filter audits by status"), "FAILED");
    expect(await screen.findByText("No audits match this filter")).toBeInTheDocument();
    await waitFor(() => expect(seen.some((s) => s.includes("status=FAILED"))).toBe(true));
  });

  it("an error shows a retry, and retry re-reads", async () => {
    let calls = 0;
    serve(() => (++calls === 1 ? HttpResponse.json({ success: false, message: "boom", data: null, errors: [] }, { status: 500 }) : page([item()])));
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Audit history" });
    await userEvent.click(await within(section).findByRole("button", { name: /try again/i }));
    expect(await within(section).findByText("72/100 · Good")).toBeInTheDocument();
    expect(section).not.toHaveTextContent("boom");
  });

  it("paginates newest-first with page/page_size", async () => {
    serve((url) => {
      const p = Number(url.searchParams.get("page"));
      return page([item({ id: `aud-p${p}`, overall_score: p })], 25, p);
    });
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Audit history" });
    expect(await within(section).findByText("Page 1 of 3")).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: /Newer/ })).toBeDisabled();
    await userEvent.click(within(section).getByRole("button", { name: /Older/ }));
    expect(await within(section).findByText("Page 2 of 3")).toBeInTheDocument();
    expect(seen.some((s) => s.includes("page=2") && s.includes("page_size=10"))).toBe(true);
  });

  it("Open opens that audit in the workspace", async () => {
    serve(() => page([item()]));
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Audit history" });
    await userEvent.click(await within(section).findByRole("button", { name: "Open" }));
    expect(search).toContain("audit=aud-h1");
  });
});

describe("Deep audit — PDF download (GMB-AUDIT-4)", () => {
  it("downloads the PDF as a dated file and releases the object URL", async () => {
    serve(() => page([item()]));
    server.use(http.get(`${GMB_BASE}/gmb/audits/aud-h1/report.pdf`, () =>
      new HttpResponse(new Blob(["%PDF-1.4 test"], { type: "application/pdf" }), { headers: { "Content-Type": "application/pdf" } })));
    const create = vi.fn(() => "blob:report");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("sendlo-gmb-audit-2026-10-10.pdf");
      expect(this.href).toBe("blob:report");
    });
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Audit history" });
    await userEvent.click(await within(section).findByRole("button", { name: /Download PDF report/ }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:report"));
  });

  it.each([
    [409, "AUDIT_NOT_FINISHED", /still running/],
    [409, "REPORT_NOT_AVAILABLE", /didn't produce a result/],
    [404, "NOT_FOUND", /kept for 30 days/],
    [429, "RATE_LIMITED", /try again in a minute/],
    [500, "REPORT_GENERATION_FAILED", /couldn't be generated/],
  ])("a %s %s download error shows user-safe copy", async (status, code, copy) => {
    serve(() => page([item()]));
    server.use(http.get(`${GMB_BASE}/gmb/audits/aud-h1/report.pdf`, () =>
      HttpResponse.json({ success: false, message: "raw server detail", data: null, errors: [{ code }] }, { status })));
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Audit history" });
    await userEvent.click(await within(section).findByRole("button", { name: /Download PDF report/ }));
    expect(await within(section).findByRole("alert")).toHaveTextContent(copy);
    expect(section).not.toHaveTextContent("raw server detail");
  });

  it("an open finished audit offers Download PDF", async () => {
    search = `${START}&audit=aud-1`;
    serve(() => page([]));
    renderWithClient(<GmbWorkspace />);
    expect(await screen.findByRole("button", { name: "Download PDF" })).toBeInTheDocument();
  });

  it("filename falls back safely without a date", () => {
    expect(auditReportFilename(null)).toBe("sendlo-gmb-audit-report.pdf");
    expect(auditReportFilename("not a date")).toBe("sendlo-gmb-audit-report.pdf");
  });

  it("filename uses the UTC date, like the backend's Content-Disposition (never the device's local date)", () => {
    expect(auditReportFilename("2026-10-11T02:00:00+05:30")).toBe("sendlo-gmb-audit-2026-10-10.pdf");
    expect(auditReportFilename("2026-10-10T23:30:00Z")).toBe("sendlo-gmb-audit-2026-10-10.pdf");
  });
});
