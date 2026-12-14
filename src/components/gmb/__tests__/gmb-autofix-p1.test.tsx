import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, makeAccount, makeLocation, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { auditActionTarget, resetAuditMemory } from "@/lib/gmbAudit";
import { FIX_WORKFLOW_SECTIONS, GOOGLE_BUSINESS_PROFILE_URL, fixWorkflowTarget } from "@/lib/gmbActions";
import type { GmbActionFix, GmbAuditAction } from "@/types/gmb";

/* GMB-AUTOFIX-P1: the Action Center's "where to fix it" guidance. It only navigates to existing Sendlo screens,
 * starts the existing reconnect flow, or shows Google Business Profile steps — it never calls a write endpoint. */

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn((u: string) => { search = new URL(u, "http://x").search.slice(1); }), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const ACTIONS = "account=acc-1&section=actions&location=loc-1";
const assign = vi.fn();

const STEPS = ["Open your Business Profile on Google.", "Go to Edit profile and open the description."];
const manual = (key = "DESCRIPTION"): GmbActionFix["manual"] => ({ key, url: GOOGLE_BUSINESS_PROFILE_URL, steps: STEPS });
const workflow = (key: string, label: string, available = true) => ({ key, label, available });

function action(over: Partial<GmbAuditAction> = {}): GmbAuditAction {
  return {
    id: "act-1", location_id: "loc-1", check_id: "PRF_002", severity: "HIGH", impact_area: "PROFILE", area: "PROFILE",
    title: "Business description is present", recommendation: "Add a description.", sendlo_action: null, last_outcome: "FAIL",
    status: "OPEN", status_changed_at: null, completed_at: null, dismissed_at: null, dismiss_reason: null,
    verification: "PENDING", verified_at: null, verified_by_audit_id: null, first_detected_at: "2026-11-20T10:00:00+00:00",
    last_detected_at: "2026-11-20T10:00:00+00:00", times_detected: 1,
    source: { audit_id: "aud-9", finding_id: "F-001", audit_available: true, first_audit_id: "aud-9", first_finding_id: "F-001" },
    expires_at: "2026-12-20T10:00:00+00:00", version: 1,
    fix: { mode: "MANUAL_OUTSIDE", workflow: null, manual: manual() },
    ...over,
  };
}

const writes: string[] = [];
function serve(items: GmbAuditAction[]) {
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
    http.get(`${GMB_BASE}/gmb/actions`, () =>
      HttpResponse.json({ ...envelope(items), metadata: { request_id: "r", page: 1, page_size: 10, total: items.length } })),
    http.get(`${GMB_BASE}/gmb/actions/summary`, () =>
      HttpResponse.json(envelope({ open: items.length, completed: 0, dismissed: 0, fixed: 0 }))),
    // Any write the guidance might make is recorded (and must not happen, except the reconnect POST).
    http.all(`${GMB_BASE}/*`, ({ request }) => {
      if (request.method !== "GET") writes.push(`${request.method} ${new URL(request.url).pathname}`);
      return undefined;
    }),
  );
}

async function card(): Promise<HTMLElement> {
  const region = await screen.findByRole("region", { name: "Action Center" });
  return (await within(region).findAllByRole("listitem"))[0];
}

beforeEach(() => {
  search = ACTIONS;
  writes.length = 0;
  assign.mockClear();
  vi.stubGlobal("location", { ...window.location, assign });
  resetAuditMemory();
  setAuthenticated();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fixWorkflowTarget", () => {
  it("maps every workflow key the backend sends to a web target", () => {
    expect(Object.keys(FIX_WORKFLOW_SECTIONS).sort()).toEqual([
      "BUSINESS_CONTEXT", "GOOGLE_RECONNECT", "LOCATION_PHOTOS", "OWNER_SERVICES", "POSTS", "POST_SERIES",
      "REVIEW_AUTOMATION", "REVIEW_REPLIES",
    ]);
    expect(fixWorkflowTarget({ mode: "GUIDED_EXISTING", workflow: workflow("REVIEW_REPLIES", "Reply"), manual: null }))
      .toEqual({ kind: "section", section: "reviews", label: "Reply" });
    expect(fixWorkflowTarget({ mode: "GUIDED_EXISTING", workflow: workflow("GOOGLE_RECONNECT", "Reconnect"), manual: null }))
      .toEqual({ kind: "reconnect", label: "Reconnect" });
    expect(fixWorkflowTarget({ mode: "GUIDED_EXISTING", workflow: workflow("LOCATION_PHOTOS", "Upload"), manual: null }))
      .toEqual({ kind: "section", section: "photos", label: "Upload" });
  });

  it("offers nothing for a switched-off workflow, an unknown key, or no workflow", () => {
    expect(fixWorkflowTarget({ mode: "MANUAL_OUTSIDE", workflow: workflow("POSTS", "Posts", false), manual: manual() })).toBeNull();
    expect(fixWorkflowTarget({ mode: "GUIDED_EXISTING", workflow: workflow("SOMETHING_NEW", "New"), manual: null })).toBeNull();
    expect(fixWorkflowTarget({ mode: "GUIDED_EXISTING", workflow: workflow("toString", "x"), manual: null })).toBeNull();
    expect(fixWorkflowTarget({ mode: "NONE", workflow: null, manual: null })).toBeNull();
    expect(fixWorkflowTarget(undefined)).toBeNull();
  });
});

describe("Review Collector is never linked as a recommendation (D3)", () => {
  it("an audit's Sendlo action REVIEW_COLLECTOR has no link target; other actions keep theirs", () => {
    expect(auditActionTarget("REVIEW_COLLECTOR")).toBeNull();
    expect(auditActionTarget("GOOGLE_MEDIA_WRITE")).toEqual({ kind: "gmb", section: "photos" }); // GMB-PHOTOS-1 web screen
    expect(auditActionTarget("REVIEW_REPLIES")).toEqual({ kind: "gmb", section: "reviews" });
  });
});

describe("Action Center fix guidance (GMB-AUTOFIX-P1)", () => {
  it("GUIDED_EXISTING opens the existing Sendlo workflow for the same location", async () => {
    serve([action({ check_id: "REV_008", fix: { mode: "GUIDED_EXISTING", workflow: workflow("REVIEW_REPLIES", "Reply to reviews in Sendlo"), manual: null } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).toHaveTextContent("Fix this in Sendlo");
    expect(within(item).queryByRole("button", { name: /on Google/ })).not.toBeInTheDocument();
    await userEvent.click(within(item).getByRole("button", { name: "Reply to reviews in Sendlo" }));
    expect(search).toContain("section=reviews");
    expect(search).toContain("location=loc-1");
    expect(writes).toEqual([]);
  });

  it.each([
    ["POSTS", "posts"],
    ["POST_SERIES", "post-series"],
    ["BUSINESS_CONTEXT", "locations"],
    ["REVIEW_AUTOMATION", "locations"],
  ])("deep link %s goes to section %s", async (key, section) => {
    serve([action({ fix: { mode: "GUIDED_EXISTING", workflow: workflow(key, `Open ${key}`), manual: null } })]);
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(within(await card()).getByRole("button", { name: `Open ${key}` }));
    expect(search).toContain(`section=${section}`);
    expect(search).toContain("location=loc-1");
  });

  it("MANUAL_OUTSIDE shows Google steps on request with only Google's fixed Business Profile link", async () => {
    serve([action({ fix: { mode: "MANUAL_OUTSIDE", workflow: null, manual: { key: "DESCRIPTION", url: "https://evil.example/", steps: STEPS } } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).toHaveTextContent("Fix this on Google");
    expect(within(item).queryByText(STEPS[1])).not.toBeInTheDocument();
    const toggle = within(item).getByRole("button", { name: "How to fix this on Google" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(within(item).getByRole("button", { name: "Hide steps" })).toHaveAttribute("aria-expanded", "true");
    const list = within(item).getByRole("list");
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(STEPS);
    const link = within(item).getByRole("link", { name: /Open Google Business Profile/ });
    // Never the server-supplied URL: only Google's own fixed entry point, in a new tab without an opener.
    expect(link).toHaveAttribute("href", "https://business.google.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(writes).toEqual([]);
  });

  it("a manual fix can also offer a related Sendlo screen", async () => {
    serve([action({ check_id: "SVC_008", fix: { mode: "MANUAL_OUTSIDE", workflow: workflow("OWNER_SERVICES", "Review your services in Sendlo"), manual: manual("SERVICES") } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).toHaveTextContent("Fix this on Google");
    expect(within(item).getByRole("button", { name: "How to fix this on Google" })).toBeInTheDocument();
    await userEvent.click(within(item).getByRole("button", { name: "Review your services in Sendlo" }));
    expect(search).toContain("section=locations");
  });

  it("photo upload opens the web Photos section for the same location (GMB-PHOTOS-1), with the Google steps as an alternative", async () => {
    serve([action({ check_id: "PHO_001", fix: { mode: "GUIDED_EXISTING", workflow: workflow("LOCATION_PHOTOS", "Upload photos to Google with Sendlo"), manual: manual("PHOTOS") } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).toHaveTextContent("Fix this in Sendlo");
    expect(item).not.toHaveTextContent("mobile app");
    expect(within(item).getByRole("button", { name: "Or do it on Google" })).toBeInTheDocument();
    await userEvent.click(within(item).getByRole("button", { name: "Upload photos to Google with Sendlo" }));
    expect(search).toContain("section=photos");
    expect(search).toContain("location=loc-1");
  });

  it("a switched-off workflow says so and falls back to the Google steps", async () => {
    serve([action({ check_id: "PHO_002", fix: { mode: "MANUAL_OUTSIDE", workflow: workflow("LOCATION_PHOTOS", "Upload photos to Google with Sendlo", false), manual: manual("PHOTOS") } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).toHaveTextContent("Fix this on Google");
    expect(item).toHaveTextContent("isn't available right now, so make this change on Google instead");
    expect(item).not.toHaveTextContent("use the Sendlo mobile app");
    expect(within(item).getByRole("button", { name: "How to fix this on Google" })).toBeInTheDocument();
  });

  it("GOOGLE_RECONNECT starts the existing reconnect flow", async () => {
    let body: unknown;
    serve([action({ check_id: "RSK_008", fix: { mode: "GUIDED_EXISTING", workflow: workflow("GOOGLE_RECONNECT", "Reconnect Google in Sendlo"), manual: null } })]);
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=s" }));
      }),
    );
    renderWithClient(<GmbWorkspace />);
    await userEvent.click(within(await card()).getByRole("button", { name: "Reconnect Google in Sendlo" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=s"));
    expect(body).toEqual({ platform: "web" });
  });

  it("shows no guidance for informational, verified-fixed or dismissed items", async () => {
    serve([
      action({ id: "a1", title: "Info item", fix: { mode: "NONE", workflow: null, manual: null } }),
      action({ id: "a2", title: "Fixed item", verification: "VERIFIED_FIXED" }),
      action({ id: "a3", title: "Dismissed item", status: "DISMISSED" }),
    ]);
    renderWithClient(<GmbWorkspace />);
    const region = await screen.findByRole("region", { name: "Action Center" });
    const items = await within(region).findAllByRole("listitem");
    for (const item of items) {
      expect(item).not.toHaveTextContent("Fix this on Google");
      expect(item).not.toHaveTextContent("Fix this in Sendlo");
    }
  });

  it("an older backend without `fix` still shows the previous Sendlo-can-help line", async () => {
    const old = action({ sendlo_action: { key: "POST_SERIES", type: "SENDLO_AVAILABLE", feature: "post_series", label: "Set up a recurring post series" } });
    delete old.fix;
    serve([old]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).toHaveTextContent("Sendlo can help: Set up a recurring post series");
    expect(item).not.toHaveTextContent("Fix this on Google");
  });

  it("with `fix` present the old line is not repeated", async () => {
    serve([action({ sendlo_action: { key: "POST_SERIES", type: "SENDLO_AVAILABLE", feature: "post_series", label: "Set up a recurring post series" },
                    fix: { mode: "GUIDED_EXISTING", workflow: workflow("POST_SERIES", "Schedule regular posts in Sendlo"), manual: null } })]);
    renderWithClient(<GmbWorkspace />);
    const item = await card();
    expect(item).not.toHaveTextContent("Sendlo can help:");
    expect(within(item).getByRole("button", { name: "Schedule regular posts in Sendlo" })).toBeInTheDocument();
  });
});
