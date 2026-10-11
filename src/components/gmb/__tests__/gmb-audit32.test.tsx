import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within } from "@testing-library/react";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  makeAccount,
  makeAudit,
  makeAuditAnalysis,
  makeAuditFinding,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { resetAuditMemory } from "@/lib/gmbAudit";
import type { GmbAudit } from "@/types/gmb";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams("account=acc-1&section=audit&location=loc-1&audit=aud-1"),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const LABEL = "From audit checks";

function serve(audit: GmbAudit) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/audits/:id`, () => HttpResponse.json(envelope(audit))),
    http.get(`${GMB_BASE}/gmb/audits/:id/findings`, () =>
      HttpResponse.json(envelope({ audit_id: "aud-1", status: audit.status, count: 1, findings: [makeAuditFinding()] })),
    ),
  );
}

/** A GMB-AUDIT-3.2 AI answer: interpretation replaced by the template, a risk card and step inserted from the checks. */
function partial(over: Partial<ReturnType<typeof makeAuditAnalysis>> = {}) {
  const base = makeAuditAnalysis();
  return makeAudit({
    analysis_source: "AI",
    analysis: {
      ...base,
      deterministic_sections: ["overall_interpretation"],
      top_priorities: [
        { priority: 1, title: "Phone number changed by Google", why_it_matters: "Google updated phoneNumbers.",
          recommended_action: "Review the change Google made.", finding_ids: ["F-001"], deterministic: true },
        { ...base.top_priorities[0], priority: 2 },
      ],
      thirty_day_plan: [{ week: 1, action: "Review the change Google made.", finding_ids: ["F-001"], deterministic: true },
        ...base.thirty_day_plan],
      ...over,
    },
  });
}

beforeEach(() => {
  resetAuditMemory();
  setAuthenticated();
});

describe("Deep audit — deterministic content labels (GMB-AUDIT-3.2)", () => {
  it("an older AI analysis without the new fields renders exactly as before", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: "AI analysis" });
    expect(within(ai).getByText(/^Written by AI from the audit's findings\. It explains/)).toBeInTheDocument();
    expect(screen.queryByText(LABEL)).not.toBeInTheDocument();
  });

  it("partially deterministic: only the replaced interpretation, inserted card and step are labelled", async () => {
    serve(partial());
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: "AI analysis" });
    expect(within(ai).getByText(/except parts marked “From audit checks”/)).toBeInTheDocument();
    const interpretation = within(ai).getByText("This reflects profile health, not search position.");
    expect(within(interpretation).getByText(LABEL)).toBeInTheDocument();
    const summary = within(ai).getByText("Your profile health score is 68 out of 100.");
    expect(summary.previousElementSibling?.textContent).not.toBe(LABEL); // the AI summary is not labelled
    const step = within(ai).getAllByText(/^Review the change Google made\./)[0];
    expect(within(step).getByText(LABEL)).toBeInTheDocument();
    expect(within(ai).getAllByText(LABEL)).toHaveLength(2);

    const priorities = screen.getByRole("region", { name: "Top priorities" });
    const cards = within(priorities).getAllByRole("listitem");
    expect(within(cards[0]).getByText(LABEL)).toBeInTheDocument();
    expect(within(cards[1]).queryByText(LABEL)).not.toBeInTheDocument(); // the AI's own card
  });

  it("a replaced executive summary is labelled", async () => {
    serve(partial({ deterministic_sections: ["executive_summary"] }));
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: "AI analysis" });
    const summary = within(ai).getByText("Your profile health score is 68 out of 100.");
    expect(summary.previousElementSibling?.textContent).toBe(LABEL);
  });

  it("a whole template answer keeps its own notice and no per-section labels", async () => {
    const audit = partial();
    serve({ ...audit, analysis_source: "TEMPLATE" });
    renderWithClient(<GmbWorkspace />);
    const section = await screen.findByRole("region", { name: "Evidence-based summary" });
    expect(within(section).getByText(/AI analysis is currently unavailable/)).toBeInTheDocument();
    expect(screen.queryByText(LABEL)).not.toBeInTheDocument(); // incl. priority cards
  });

  it("an unknown section name is ignored, never breaks the page", async () => {
    serve(partial({ deterministic_sections: ["strengths"] }));
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: "AI analysis" });
    expect(within(ai).getByText("Your hours are complete.")).toBeInTheDocument();
    expect(within(within(ai).getByText("This reflects profile health, not search position.")).queryByText(LABEL)).toBeNull();
  });
});
