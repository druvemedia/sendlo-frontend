import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { http, HttpResponse } from "msw";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  makeAccount,
  makeAudit,
  makeAuditAnalysis,
  makeAuditFinding,
  makeAuditResult,
  makeDomainScore,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { auditAge, auditBandMeaning, auditOutcomeLabel, outcomeNextStep, resetAuditMemory } from "@/lib/gmbAudit";
import COPY from "@/lib/gmb-audit-copy.json";
import { findingNextStep, findingTitle, outcomeCount, plainRefs } from "@/lib/gmbAuditCopy";
import type { GmbAudit, GmbAuditFinding } from "@/types/gmb";

/*
 * GMB-AUDIT-UX-2 / UX-2.1: the approved visual report and its plain-English copy. Presentation only — every value,
 * status and order comes from the API; the wording comes from the shared display copy.
 */

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn((u: string) => { search = new URL(u, "http://x").search.slice(1); }), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const OPEN = "account=acc-1&section=audit&location=loc-1&audit=aud-1";
const findingRequests: string[] = [];

const FINDINGS: GmbAuditFinding[] = [
  makeAuditFinding(), // PRF_002 FAIL
  makeAuditFinding({ finding_id: "F-002", check_id: "HRS_001", outcome: "PASS", severity: "MEDIUM", title: "Opening hours are set",
                     current_state: "Meets: Opening hours are set", evidence: { detail: "Open 6 days a week", values: {} } }),
  makeAuditFinding({ finding_id: "F-004", check_id: "REV_006", outcome: "UNKNOWN", severity: "MEDIUM", impact_area: "REPUTATION",
                     title: "Review response rate", current_state: "Not evaluated: the data needed was not available in this audit", evidence: null }),
  makeAuditFinding({ finding_id: "F-005", check_id: "PHO_001", outcome: "FAIL", severity: "MEDIUM", impact_area: "PHOTOS",
                     title: "Owner photos are present", recommendation: "Upload photos of your business, team and work.",
                     evidence: { detail: "No owner photos (see PHO_001)", values: {} } }),
  makeAuditFinding({ finding_id: "F-006", check_id: "REV_016", outcome: "OBSERVED", severity: "INFO", impact_area: "REPUTATION",
                     title: "Rating distribution", evidence: { detail: "Stars: 5★ 20", values: {} } }),
  makeAuditFinding({ finding_id: "F-007", check_id: "PRF_013", outcome: "NA", severity: "LOW", title: "Service-area business lists the areas it serves", evidence: null }),
];

function serve(audit: GmbAudit, findings: GmbAuditFinding[] = FINDINGS) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/audits/aud-1`, () => HttpResponse.json(envelope(audit))),
    http.get(`${GMB_BASE}/gmb/audits/aud-1/findings`, ({ request }) => {
      findingRequests.push(new URL(request.url).search);
      return HttpResponse.json(envelope({ audit_id: "aud-1", status: audit.status, count: findings.length, findings }));
    }),
  );
}

const health = () => screen.findByRole("region", { name: "Your profile health" });
const findingsSection = async () => {
  const s = await screen.findByRole("region", { name: "All findings" });
  await within(s).findByRole("navigation", { name: "Areas" });
  return s;
};

beforeEach(() => {
  search = OPEN;
  findingRequests.length = 0;
  resetAuditMemory();
  setAuthenticated();
});
afterEach(() => vi.restoreAllMocks());

/* --------------------------------------------------------------------------------------- copy */

/**
 * SHA-256 of the approved copy's canonical, LF-terminated bytes — exactly the blob Git stores, and the digest
 * gmb-service pins for its `display_copy.json`. `.gitattributes` checks the file out with LF everywhere.
 */
const COPY_SHA256 = "92ee2b2d70e092ea50dd32192c84485ac00f0236e92bf3d36235a1bc53ad4f3b";
const COPY_PATH = path.join(process.cwd(), "src/lib/gmb-audit-copy.json");

/**
 * The committed LF bytes of a checkout. The ONLY difference tolerated is a whole-file CRLF checkout (a Windows clone
 * made with `core.autocrlf=true` before the `eol=lf` attribute existed); mixed endings or a stray CR are rejected, and
 * every other byte must match the pin exactly. `latin1` maps bytes 1:1, so no byte is reinterpreted.
 */
function canonicalCopyBytes(raw: Buffer): Buffer {
  const text = raw.toString("latin1");
  const lf = text.replace(/\r\n/g, "\n");
  if (lf.includes("\r")) throw new Error("gmb-audit-copy.json contains a stray carriage return");
  const crlfCount = text.split("\r\n").length - 1;
  if (crlfCount !== 0 && crlfCount !== lf.split("\n").length - 1) {
    throw new Error("gmb-audit-copy.json mixes CRLF and LF line endings");
  }
  return Buffer.from(lf, "latin1");
}

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

describe("Shared display copy (GMB-AUDIT-UX-2.1)", () => {
  it("is the approved file shared with the PDF (gmb-service display_copy.json pins the same hash)", () => {
    expect(sha256(canonicalCopyBytes(readFileSync(COPY_PATH)))).toBe(COPY_SHA256);
  });

  it("pins the approved content independent of the checkout's line endings, and still exactly", () => {
    const lf = canonicalCopyBytes(readFileSync(COPY_PATH));
    const crlf = Buffer.from(lf.toString("latin1").replace(/\n/g, "\r\n"), "latin1");
    // 1–2. The same approved copy, checked out with LF or with CRLF, hashes to the one pinned digest.
    expect(lf.includes(0x0d)).toBe(false);
    expect(sha256(canonicalCopyBytes(lf))).toBe(COPY_SHA256);
    expect(sha256(canonicalCopyBytes(crlf))).toBe(COPY_SHA256);
    // 3. A real content change fails, in either line-ending form.
    const edited = Buffer.from(lf.toString("latin1").replace("Looks good", "Looks fine"), "latin1");
    expect(edited.equals(lf)).toBe(false);
    expect(sha256(canonicalCopyBytes(edited))).not.toBe(COPY_SHA256);
    expect(sha256(canonicalCopyBytes(Buffer.from(edited.toString("latin1").replace(/\n/g, "\r\n"), "latin1")))).not.toBe(
      COPY_SHA256,
    );
    // 4. A partly converted file (first line CRLF, the rest LF) is rejected, not normalized.
    const [first, ...rest] = lf.toString("latin1").split("\n");
    expect(() => canonicalCopyBytes(Buffer.from(`${first}\r\n${rest.join("\n")}`, "latin1"))).toThrow(
      "mixes CRLF and LF",
    );
    // 5. A stray carriage return (not part of a CRLF pair) is rejected.
    expect(() => canonicalCopyBytes(Buffer.from(lf.toString("latin1").replace("\n", "\r"), "latin1"))).toThrow(
      "stray carriage return",
    );
  });

  it("is checked out with LF on every platform (.gitattributes)", () => {
    const attributes = path.join(process.cwd(), ".gitattributes");
    const rules = existsSync(attributes) ? readFileSync(attributes, "utf8").split(/\r?\n/) : [];
    expect(rules).toContain("src/lib/gmb-audit-copy.json text eol=lf");
  });

  it("every check has a title, an about line and a next step; informational advice is a tip", () => {
    const checks = Object.entries(COPY.checks);
    expect(checks.length).toBe(135);
    for (const [id, c] of checks) {
      expect(c.title && c.about && c.next_step, id).toBeTruthy();
      expect(["why", "what"]).toContain(c.about_kind);
      expect(["action", "tip"]).toContain(c.next_step_kind);
    }
    expect(COPY.checks.KWD_001.next_step_kind).toBe("tip");
    expect(COPY.checks.REV_016.next_step_kind).toBe("tip");
  });

  it("status words stay distinct and never make a failure sound fine", () => {
    const labels = ["PASS", "FAIL", "PARTIAL", "UNKNOWN", "NA", "OBSERVED"].map(auditOutcomeLabel);
    expect(labels).toEqual(["Looks good", "Needs fixing", "Partly met", "We couldn't check this", "Doesn't apply to you", "For your information"]);
    expect(new Set(labels).size).toBe(6);
    expect(outcomeCount("FAIL", 1)).toBe("1 needs fixing");
    expect(outcomeCount("FAIL", 8)).toBe("8 need fixing");
  });

  it("unknown check ids fall back to the stored text; check references stay traceable", () => {
    const f = makeAuditFinding({ check_id: "NEW_123", title: "A newer check", recommendation: "Do the newer thing." });
    expect(findingTitle(f)).toBe("A newer check");
    expect(findingNextStep(f)).toEqual({ text: "Do the newer thing.", kind: "action" });
    expect(plainRefs("No owner photos (see PHO_001)")).toBe("No owner photos (see “Have you uploaded your own photos?”, PHO_001)");
    expect(plainRefs("Kept (see ZZZ_999)")).toBe("Kept (see ZZZ_999)");
  });
});

/* ------------------------------------------------------------------------------------ overview */

describe("Overview (GMB-AUDIT-UX-2)", () => {
  it.each([
    [91, "EXCELLENT", "Excellent", /great shape/],
    [74, "GOOD", "Good", /good shape\. A few things could be better/],
    [58, "NEEDS_ATTENTION", "Needs attention", /Several important things/],
    [32, "POOR", "Needs a lot of work", /Many things need fixing/],
    [38, "ACTION_REQUIRED", "Action required", /An urgent problem needs fixing first/],
  ])("score %s / %s shows the stored band, its plain meaning and the dial", async (score, band, label, meaning) => {
    serve(makeAudit({ status: "COMPLETED", result: makeAuditResult({ overall_score: score, overall_band: band }) }));
    renderWithClient(<GmbWorkspace />);
    const h = await health();
    expect(within(h).getByRole("img", { name: `Profile health ${score} out of 100, ${label}` })).toBeInTheDocument();
    expect(within(h).getByText(label)).toBeInTheDocument();
    expect(within(h).getByText(meaning)).toBeInTheDocument();
  });

  it("the score explanation matches the scoring rules and never claims a position", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const h = await health();
    await userEvent.click(within(h).getByText("How the score works"));
    const text = within(h).getByText(/^Your score shows how much of your Google profile/).textContent ?? "";
    expect(text).toMatch(/It's based on \d+ checks\./);
    expect(text).toContain("Important checks count for more, and a partly met check counts as half.");
    expect(text).toContain("Checks we couldn't do are left out — they never count as zero.");
    expect(text).toContain("Your score is not your position on Google Search or Maps.");
  });

  it("the result breakdown comes from finding_counts, with a written word next to every shape", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const h = await health();
    const key = within(h).getByRole("list", { name: "Checks by result" });
    expect(key).toHaveTextContent("8 need fixing");
    expect(key).toHaveTextContent("10 partly met");
    expect(key).toHaveTextContent("60 look good");
    expect(key).toHaveTextContent("12 couldn't check");
    expect(within(h).getByText("Plus 20 that don't apply to you and 10 shown for your information.")).toBeInTheDocument();
  });

  it("a missing score says 'No score' and missing counts never show as 0", async () => {
    serve(makeAudit({ result: makeAuditResult({ overall_score: null, overall_band: "INSUFFICIENT_DATA", finding_counts: {} }) }));
    renderWithClient(<GmbWorkspace />);
    const h = await health();
    expect(within(h).getByText("No score")).toBeInTheDocument();
    expect(within(h).getByText("Not enough data to score")).toBeInTheDocument();
    expect(within(h).getByText("Result counts aren't available for this audit.")).toBeInTheDocument();
    expect(within(h).queryByText(/^0$/)).not.toBeInTheDocument();
  });

  it("shows the business, the audit date and age; the partial notice explains missing data", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    await health();
    expect(screen.getAllByText("Acme Coffee").length).toBeGreaterThan(0);
    expect(screen.getByText(/^Checked .*\d{4}/)).toBeInTheDocument();
    expect(screen.getAllByText("Some Google data unavailable").length).toBeGreaterThan(0);
    expect(screen.getByText(/left out of your score, not counted as zero/)).toBeInTheDocument();
  });

  it("long business names wrap instead of overflowing", async () => {
    const name = "Sri Lakshmi Venkateswara Bridal Makeup and Hair Styling Studio for Weddings and Receptions";
    serve(makeAudit({ business: { name, primary_category: "Beauty salon", locality: "Pune", early_stage_profile: false } }));
    renderWithClient(<GmbWorkspace />);
    await health();
    expect(screen.getByText(name)).toHaveClass("break-words");
  });
});

/* --------------------------------------------------------------------------- fix these first */

describe("Fix these first, working well, next step (GMB-AUDIT-UX-2)", () => {
  it("shows at most three priorities in backend order; AI text is marked AI", async () => {
    const analysis = makeAuditAnalysis({
      top_priorities: [1, 2, 3, 4].map((n) => ({ priority: n, title: `Priority ${n}`, why_it_matters: "w", recommended_action: `Do ${n}`, finding_ids: ["F-001"] })),
    });
    serve(makeAudit({ analysis }));
    renderWithClient(<GmbWorkspace />);
    const p = await screen.findByRole("region", { name: "Fix these first" });
    const cards = within(p).getAllByRole("listitem");
    expect(cards).toHaveLength(3);
    ["Priority 1", "Priority 2", "Priority 3"].forEach((t, i) => expect(cards[i]).toHaveTextContent(t));
    expect(within(cards[0]).getByText("(written by AI)")).toBeInTheDocument();
    expect(within(p).queryByText("Priority 4")).not.toBeInTheDocument();
  });

  it("'Details' opens that finding in All findings", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const p = await screen.findByRole("region", { name: "Fix these first" });
    await userEvent.click(await within(p).findByRole("button", { name: /^Details for/ }));
    const f = await findingsSection();
    const row = f.querySelector("#gmb-finding-F-001") as HTMLElement;
    expect(row.querySelector("details")?.open).toBe(true);
  });

  it("'Track in Action Center' opens the existing Action Center for this location (nothing is created)", async () => {
    const writes: string[] = [];
    server.use(http.all(`${GMB_BASE}/gmb/actions*`, ({ request }) => { writes.push(request.method); return HttpResponse.json(envelope([])); }));
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const next = await screen.findByRole("region", { name: "Your next step" });
    await userEvent.click(within(next).getByRole("button", { name: /Track in Action Center/ }));
    expect(search).toContain("section=actions");
    expect(search).toContain("location=loc-1");
    expect(writes.filter((m) => m !== "GET")).toEqual([]);
  });

  it("no failed checks: nothing to fix; 'working well' lists fully met areas and AI strengths", async () => {
    const domain_scores = makeAuditResult().domain_scores;
    domain_scores.PHOTOS = makeDomainScore("PHOTOS", { counts: { PASS: 8, PARTIAL: 0, FAIL: 0, UNKNOWN: 0, NA: 0, OBSERVED: 0 } });
    serve(makeAudit({ result: makeAuditResult({ domain_scores }), analysis: makeAuditAnalysis({ top_priorities: [] }) }), [FINDINGS[1]]);
    renderWithClient(<GmbWorkspace />);
    const p = await screen.findByRole("region", { name: "Fix these first" });
    expect(await within(p).findByText("Nothing needs fixing right now.")).toBeInTheDocument();
    const well = screen.getByRole("region", { name: "Already working well" });
    expect(within(well).getByText(/including every check in Photos/)).toBeInTheDocument();
    expect(within(well).getByText("Your hours are complete.")).toBeInTheDocument();
    expect(within(well).getByText("(written by AI)")).toBeInTheDocument();
  });

  it("a template (non-AI) plan uses the approved next steps and is labelled as the audit's own summary", async () => {
    serve(makeAudit({ analysis_source: "TEMPLATE" }));
    renderWithClient(<GmbWorkspace />);
    const next = await screen.findByRole("region", { name: "Your next step" });
    expect(await within(next).findAllByText("Write a description that explains what you offer and where.")).not.toHaveLength(0);
    expect(within(next).getByText("From the audit's own summary.")).toBeInTheDocument();
    expect(within(next).queryByText("(written by AI)")).not.toBeInTheDocument();
  });

  it("without an analysis there is no plan or AI text — only facts", async () => {
    serve(makeAudit({ analysis: null, evidence_available: false }));
    renderWithClient(<GmbWorkspace />);
    await screen.findByRole("region", { name: "Fix these first" });
    expect(screen.queryByText("(written by AI)")).not.toBeInTheDocument();
    expect(screen.queryByText("See the full 30-day plan")).not.toBeInTheDocument();
    expect(screen.getByText("Track the fixes from this audit in Action Center.")).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------------- areas + findings */

describe("Area by area and All findings (GMB-AUDIT-UX-2)", () => {
  it("each area row shows its score and one mark per check; selecting it opens that area's checks", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const areas = await screen.findByRole("region", { name: "Area by area" });
    const photos = await within(areas).findByRole("button", { name: /^Photos: 72 out of 100\. 1 needs fixing\./ });
    expect(within(photos).getByRole("img", { name: "1 needs fixing" })).toBeInTheDocument();
    await userEvent.click(photos);
    const f = await findingsSection();
    expect(within(f).getByRole("heading", { name: /^Photos/ })).toBeInTheDocument();
    expect(within(f).getByText("Have you uploaded your own photos?")).toBeInTheDocument();
    expect(within(f).queryByText("Does your profile have a description?")).not.toBeInTheDocument();
    expect(findingRequests).toEqual([""]); // one unfiltered request; filtering is local and keeps the API order
  });

  it("a finding opens to its next step, why it matters (only when the catalogue gives a reason) and technical details", async () => {
    serve(makeAudit({ analysis_source: "TEMPLATE" }));
    renderWithClient(<GmbWorkspace />);
    const f = await findingsSection();
    await userEvent.click(within(f).getByText("Does your profile have a description?"));
    const desc = f.querySelector("#gmb-finding-F-001") as HTMLElement;
    expect(desc.querySelector("details")?.open).toBe(true);
    expect(within(desc).getByText("What you can do next")).toBeInTheDocument();
    expect(within(desc).getByText("Write a description that explains what you offer and where.")).toBeInTheDocument();
    expect(within(desc).getByText("Why this matters")).toBeInTheDocument();
    expect(within(desc).getByText("Customers can read what your business does.")).toBeInTheDocument();
    expect(within(desc).getByText(/Check: Business description is present \(PRF_002\) · How sure we are: 100%/)).toBeInTheDocument();
    expect(within(desc).getByText("description length: 0")).toBeInTheDocument();
    const photos = f.querySelector("#gmb-finding-F-005") as HTMLElement;
    expect(within(photos).getByText("What we look at")).toBeInTheDocument(); // PHO_001's text is a definition, not a reason
    expect(within(photos).getByText("No owner photos (see “Have you uploaded your own photos?”, PHO_001)")).toBeInTheDocument();
  });

  it("every status keeps its own words: looks good, couldn't check, doesn't apply, for information", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const f = await findingsSection();
    const nav = within(f).getByRole("navigation", { name: "Areas" });
    expect(within(f).getByRole("heading", { name: /We couldn't check these/ })).toBeInTheDocument();
    await userEvent.click(within(f).getByText("How many of your reviews have a reply"));
    expect(within(f).getByText(/We couldn't check this because Google didn't share the data this time/)).toBeInTheDocument();
    await userEvent.click(within(nav).getByRole("button", { name: /^Profile basics/ }));
    await userEvent.click(within(f).getByRole("button", { name: /^All 3 checks$/ }));
    expect(within(f).getByRole("heading", { name: /Looks good/ })).toBeInTheDocument();
    expect(within(f).getByRole("heading", { name: /Doesn't apply to you/ })).toBeInTheDocument();
    await userEvent.click(within(f).getByText("Are your opening hours set?"));
    expect(within(f).getByText("Nothing to do. This already looks good.")).toBeInTheDocument();
    await userEvent.click(within(nav).getByRole("button", { name: /^Reviews/ }));
    await userEvent.click(within(f).getByRole("button", { name: /^All 2 checks$/ }));
    expect(within(f).getByRole("heading", { name: /For your information/ })).toBeInTheDocument();
    await userEvent.click(within(f).getByText("How your ratings spread across 1 to 5 stars"));
    expect(within(f).getByText("Tip")).toBeInTheDocument();
  });

  it("an area with only checks we couldn't do says so once, and is not a zero", async () => {
    const perf = ["PER_001", "PER_003"].map((c, i) =>
      makeAuditFinding({ finding_id: `F-P${i}`, check_id: c, outcome: "UNKNOWN", impact_area: "PERFORMANCE", evidence: null }));
    serve(makeAudit(), perf);
    renderWithClient(<GmbWorkspace />);
    const areas = await screen.findByRole("region", { name: "Area by area" });
    await userEvent.click(await within(areas).findByRole("button", { name: /^Customer actions: no score yet\. No data yet — not a zero\./ }));
    const f = await findingsSection();
    expect(within(f).getByText(/No score yet — this is not a zero\./)).toBeInTheDocument();
    expect(within(f).queryByText(/Google didn't share the data this time\. We'll try again in your next audit\.$/, { selector: "details p" })).toBeNull();
  });

  it("empty area data and an empty findings list render calmly", async () => {
    serve(makeAudit({ result: makeAuditResult({ domain_scores: {} }) }), []);
    renderWithClient(<GmbWorkspace />);
    const f = await screen.findByRole("region", { name: "All findings" });
    expect(await within(f).findByText("No findings for this audit.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Area by area" })).not.toBeInTheDocument();
  });

  it("keyboard: area rows and findings open with Enter", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    const areas = await screen.findByRole("region", { name: "Area by area" });
    const photos = await within(areas).findByRole("button", { name: /^Photos:/ });
    photos.focus();
    await userEvent.keyboard("{Enter}");
    const f = await findingsSection();
    expect(within(f).getByRole("heading", { name: /^Photos/ })).toBeInTheDocument();
    const summary = within(f).getByText("Have you uploaded your own photos?").closest("summary") as HTMLElement;
    // A native <summary> is focusable and toggles with Enter/Space in browsers (checked in the Playwright suite;
    // jsdom doesn't implement the toggle).
    summary.focus();
    expect(summary).toHaveFocus();
  });

  it("long findings wrap and the disclaimer is always shown unchanged", async () => {
    const long = "A".repeat(120) + " very long evidence text".repeat(20);
    serve(makeAudit(), [makeAuditFinding({ check_id: "NEW_1", title: long, recommendation: long, evidence: { detail: long, values: {} } })]);
    renderWithClient(<GmbWorkspace />);
    const f = await findingsSection();
    expect(within(f).getAllByText(long)[0]).toHaveClass("break-words");
    expect(screen.getByText(makeAudit().disclaimer)).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------------------- helpers */

describe("Plain-language helpers", () => {
  it("band meanings exist only for real bands; a null score always says not enough data", () => {
    expect(auditBandMeaning("GOOD", null)).toMatch(/couldn't check enough/);
    expect(auditBandMeaning("SOMETHING_NEW", 50)).toBe("");
  });

  it("audit age and next steps", () => {
    const now = new Date("2026-10-11T12:00:00Z");
    expect(auditAge("2026-10-11T08:00:00Z", now)).toBe("today");
    expect(auditAge("2026-10-10T08:00:00Z", now)).toBe("yesterday");
    expect(auditAge("2026-10-01T08:00:00Z", now)).toBe("10 days ago");
    expect(auditAge("nope", now)).toBeNull();
    expect(outcomeNextStep("FAIL")).toBeNull();
    expect(outcomeNextStep("PASS")).toBe("Nothing to do. This already looks good.");
  });

  it("no competitor or ranking language anywhere in the report", async () => {
    serve(makeAudit());
    renderWithClient(<GmbWorkspace />);
    await health();
    await findingsSection();
    expect(document.body.textContent ?? "").not.toMatch(/competitor|outrank|ranked|#1|top of google|first page/i);
  });
});
