import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/reviews",
  useSearchParams: () => new URLSearchParams(search),
}));

import { QuestionnairePanel } from "@/components/reviews/questionnaire-panel";

beforeEach(() => {
  setAuthenticated();
  replace.mockClear();
  search = "";
  // GAP-4: QuestionnaireDrafts now always mounts PublishedQuestionnairePanel
  // alongside the draft list — default every test to "nothing published yet"
  // unless a test overrides this for its own scenario.
  server.use(
    http.get(`${REVIEW_BASE}/review/businesses/:businessId/services/:serviceId/questionnaire`, () =>
      HttpResponse.json(errorEnvelope("No published questionnaire for this service yet"), { status: 404 }),
    ),
  );
});

const B = "b1";
const svcResp = (over: Record<string, unknown> = {}) => ({
  niche_id: "n1",
  services: [
    { id: "s1", slug: "haircut", name: "Haircut", description: null, position: 0, is_enabled: true },
    { id: "s2", slug: "colour", name: "Colour", description: null, position: 1, is_enabled: false },
  ],
  ...over,
});
const draftBase = `${REVIEW_BASE}/review/businesses/${B}/services/s1/questionnaire-drafts`;
const q = (id: string, prompt: string) => ({
  id,
  kind: "TEXT",
  prompt,
  position: 0,
  is_required: true,
  max_length: 500,
  options: [],
});
const fullDraft = (over: Record<string, unknown> = {}) => ({
  id: "v1",
  question_set_id: "qs1",
  business_id: B,
  version: 1,
  status: "DRAFT",
  generated_by: "AI",
  generation_provider: "stub",
  generation_model: "m1",
  generation_input_hash: "h",
  source_version_id: null,
  generated_at: "2026-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  generation_input_snapshot: null,
  generation_prompt_tokens: null,
  generation_completion_tokens: null,
  question_count: 1,
  questions: [q("q1", "How was your visit?")],
  ...over,
});

function mockServices(resp = svcResp()) {
  server.use(
    http.get(`${REVIEW_BASE}/review/businesses/${B}/services`, () => HttpResponse.json(envelope(resp))),
  );
}

describe("QuestionnairePanel (O-07 / O-08)", () => {
  it("no niche → points at Edit business to pick one", async () => {
    mockServices(svcResp({ niche_id: null, services: [] }));
    renderWithClient(<QuestionnairePanel businessId={B} />);
    expect(await screen.findByText(/set a niche first/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /edit business/i })).toHaveAttribute(
      "href",
      `/reviews/businesses/${B}/edit`,
    );
  });

  it("niche but no enabled service → points at the Services tab", async () => {
    mockServices(svcResp({ services: svcResp().services.map((s) => ({ ...s, is_enabled: false })) }));
    renderWithClient(<QuestionnairePanel businessId={B} />);
    expect(await screen.findByText(/turn on a service first/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go to services/i })).toHaveAttribute(
      "href",
      `/reviews?business=${B}&section=services`,
    );
  });

  it("no drafts → 'No drafts yet' + the real live-questionnaire panel (nothing published)", async () => {
    mockServices();
    server.use(http.get(draftBase, () => HttpResponse.json(envelope({ drafts: [] }))));
    renderWithClient(<QuestionnairePanel businessId={B} />);
    expect(await screen.findByText(/no drafts yet/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^live questionnaire$/i })).toBeInTheDocument();
    expect(await screen.findByText(/nothing published yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /generate draft/i })).toBeEnabled();
  });

  it("GAP-4: a published version renders in its own panel, distinct from the draft list", async () => {
    mockServices();
    server.use(
      http.get(draftBase, () => HttpResponse.json(envelope({ drafts: [] }))),
      http.get(`${REVIEW_BASE}/review/businesses/${B}/services/s1/questionnaire`, () =>
        HttpResponse.json(
          envelope({
            id: "live-v1",
            version: 3,
            status: "PUBLISHED",
            is_business_override: true,
            published_at: "2026-01-01T00:00:00Z",
            question_count: 1,
            questions: [q("lq1", "How was your visit?")],
          }),
        ),
      ),
    );
    renderWithClient(<QuestionnairePanel businessId={B} />);
    expect(await screen.findByText(/live · v3/i)).toBeInTheDocument();
    expect(screen.getByText(/business override/i)).toBeInTheDocument();
    expect(screen.getByText(/no drafts yet/i)).toBeInTheDocument();
  });

  it("generate → POST {objective}, preview renders, button is disabled while pending", async () => {
    mockServices();
    let drafts: unknown[] = [];
    let postBody: unknown;
    server.use(
      http.get(draftBase, () => HttpResponse.json(envelope({ drafts }))),
      http.get(`${draftBase}/v1`, () => HttpResponse.json(envelope(fullDraft()))),
      http.post(draftBase, async ({ request }) => {
        postBody = await request.json();
        drafts = [{ ...fullDraft(), questions: undefined }];
        await new Promise((r) => setTimeout(r, 20));
        return HttpResponse.json(envelope(fullDraft()), { status: 200 });
      }),
    );
    renderWithClient(<QuestionnairePanel businessId={B} />);

    await userEvent.click(await screen.findByRole("button", { name: /generate draft/i }));
    await userEvent.type(
      screen.getByLabelText(/what should this questionnaire focus on/i),
      "wait time",
    );
    const submit = screen.getByRole("button", { name: /^generate draft$/i });
    await userEvent.click(submit);
    // duplicate-submit guard
    expect(screen.getByRole("button", { name: /generating/i })).toBeDisabled();

    expect(await screen.findByText(/how was your visit\?/i)).toBeInTheDocument();
    expect(postBody).toEqual({ objective: "wait time" });
  });

  it("publish asks for confirmation, then POSTs publish and shows the live-version status", async () => {
    mockServices();
    server.use(
      http.get(draftBase, () => HttpResponse.json(envelope({ drafts: [{ ...fullDraft() }] }))),
      http.get(`${draftBase}/v1`, () => HttpResponse.json(envelope(fullDraft()))),
      http.post(`${draftBase}/v1/publish`, () =>
        HttpResponse.json(
          envelope({
            question_set_version_id: "v1",
            version: 1,
            status: "PUBLISHED",
            published_at: "2026-01-02T00:00:00Z",
            previous_version_id: "v0",
          }),
        ),
      ),
    );
    renderWithClient(<QuestionnairePanel businessId={B} />);

    await userEvent.click(await screen.findByRole("button", { name: /^publish$/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/replaces the live questionnaire|becomes the live questionnaire/i)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: /^publish$/i }));

    expect(await screen.findByText(/published v1/i)).toBeInTheDocument();
    expect(screen.getByText(/previous version was archived/i)).toBeInTheDocument();
  });

  it("discard asks for confirmation then POSTs discard", async () => {
    mockServices();
    let discarded = false;
    server.use(
      http.get(draftBase, () => HttpResponse.json(envelope({ drafts: discarded ? [] : [fullDraft()] }))),
      http.get(`${draftBase}/v1`, () => HttpResponse.json(envelope(fullDraft()))),
      http.post(`${draftBase}/v1/discard`, () => {
        discarded = true;
        return HttpResponse.json(envelope({ question_set_version_id: "v1", status: "ARCHIVED" }));
      }),
    );
    renderWithClient(<QuestionnairePanel businessId={B} />);

    await userEvent.click(await screen.findByRole("button", { name: /^discard$/i }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /discard draft/i }));
    await waitFor(() => expect(discarded).toBe(true));
  });
});
