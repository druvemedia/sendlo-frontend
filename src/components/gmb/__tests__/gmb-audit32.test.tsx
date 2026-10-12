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
    await screen.findByRole("region", { name: /Written analysis/ });
    expect(screen.getAllByText(/^Written by AI from this audit's findings\. Your score and checks come straight from the audit\.$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(LABEL)).not.toBeInTheDocument();
  });

  it("partially deterministic: only the replaced interpretation, inserted card and step are labelled", async () => {
    serve(partial());
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: /Written analysis/ });
    expect(screen.getByText(/Parts marked “From audit checks” use the audit’s own text\./)).toBeInTheDocument();
    const interpretation = within(ai).getByText("This reflects profile health, not search position.");
    expect(within(interpretation).getByText(LABEL)).toBeInTheDocument();
    const summary = within(ai).getByText("Your profile health score is 68 out of 100.");
    expect(summary.previousElementSibling?.textContent).not.toBe(LABEL); // the AI summary is not labelled
    expect(within(ai).getAllByText(LABEL)).toHaveLength(1); // the interpretation
    // GMB-AUDIT-UX-1: the 30-day plan is its own section; the inserted step keeps its label there.
    const steps = screen.getByRole("region", { name: "Your next step" });
    // UX-2.1: a step from the checks shows the approved next step of its finding (PRF_002), still labelled.
    const step = (await within(steps).findAllByText("Write a description that explains what you offer and where.")).map((n) => n.closest("li")).find(Boolean) as HTMLElement;
    expect(within(step).getByText(LABEL)).toBeInTheDocument();
    expect(within(steps).getAllByText(LABEL)).toHaveLength(1);

    const priorities = screen.getByRole("region", { name: "Fix these first" });
    const cards = within(priorities).getAllByRole("listitem");
    expect(within(cards[0]).getByText(LABEL)).toBeInTheDocument();
    expect(within(cards[1]).queryByText(LABEL)).not.toBeInTheDocument(); // the AI's own card
  });

  it("a replaced executive summary is labelled", async () => {
    serve(partial({ deterministic_sections: ["executive_summary"] }));
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: /Written analysis/ });
    const summary = within(ai).getByText("Your profile health score is 68 out of 100.");
    expect(summary.previousElementSibling?.textContent).toBe(LABEL);
  });

  it("a whole template answer keeps its own notice and no per-section labels", async () => {
    const audit = partial();
    serve({ ...audit, analysis_source: "TEMPLATE" });
    renderWithClient(<GmbWorkspace />);
    await screen.findByRole("region", { name: "Summary" });
    expect(screen.getByText(/the AI analysis wasn't available/)).toBeInTheDocument();
    expect(screen.queryByText(LABEL)).not.toBeInTheDocument(); // incl. priority cards
  });

  it("an unknown section name is ignored, never breaks the page", async () => {
    serve(partial({ deterministic_sections: ["strengths"] }));
    renderWithClient(<GmbWorkspace />);
    const ai = await screen.findByRole("region", { name: /Written analysis/ });
    const well = screen.getByRole("region", { name: "Already working well" });
    expect(within(well).getByText("Your hours are complete.")).toBeInTheDocument();
    expect(within(well).queryByText(LABEL)).toBeNull(); // "strengths" is not a valid section name
    expect(within(within(ai).getByText("This reflects profile health, not search position.")).queryByText(LABEL)).toBeNull();
  });
});
