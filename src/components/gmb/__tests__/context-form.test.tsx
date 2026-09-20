import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAutomation,
  makeContext,
  makeLocation,
  renderWithClient,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { qk } from "@/lib/queryKeys";
import { ContextForm } from "@/components/gmb/context-form";
import type { GmbBusinessContext } from "@/types/gmb";

const URL_ = `${GMB_BASE}/gmb/locations/loc-1/context`;

function serveContext(ctx: GmbBusinessContext | null) {
  server.use(http.get(URL_, () => HttpResponse.json(envelope(ctx))));
}

/** Records the raw PUT body text and how many PUTs were made. */
function servePut(respond: (body: Record<string, unknown>) => Response | Promise<Response>) {
  const seen = { raw: "", body: {} as Record<string, unknown>, calls: 0 };
  server.use(
    http.put(URL_, async ({ request }) => {
      seen.calls++;
      seen.raw = await request.text();
      seen.body = JSON.parse(seen.raw);
      return respond(seen.body);
    }),
  );
  return seen;
}

const field = (name: RegExp) => screen.findByLabelText(name) as Promise<HTMLInputElement | HTMLTextAreaElement>;
const saveBtn = () => screen.getByRole("button", { name: /save business context|saving/i });

beforeEach(() => setAuthenticated());
afterEach(() => server.events.removeAllListeners());

describe("ContextForm — loading and populating", () => {
  it("populates every field from the server context, arrays one per line", async () => {
    serveContext(makeContext());
    renderWithClient(<ContextForm locationId="loc-1" />);

    expect(await field(/^business name/i)).toHaveValue("Acme Coffee");
    expect(screen.getByLabelText(/^category/i)).toHaveValue("Coffee shop");
    expect(screen.getByLabelText(/^description/i)).toHaveValue("Neighbourhood roaster.");
    expect(screen.getByLabelText(/^brand tone/i)).toHaveValue("warm, concise");
    expect(screen.getByLabelText(/^language/i)).toHaveValue("en");
    expect(screen.getByLabelText(/^brand instructions/i)).toHaveValue("Always thank the reviewer.");
    expect(screen.getByLabelText(/^forbidden topics/i)).toHaveValue("politics\npricing");
    expect(screen.getByLabelText(/^preferred phrases/i)).toHaveValue("Thanks for stopping by");
    expect(screen.getByLabelText(/^sign-off/i)).toHaveValue("— The Acme team");
    expect(screen.getByLabelText(/^escalation contact/i)).toHaveValue("help@acme.example");
    expect(saveBtn()).toBeDisabled(); // nothing changed yet
  });

  it("data: null renders an empty, editable form — not an error", async () => {
    serveContext(null);
    renderWithClient(<ContextForm locationId="loc-1" />);

    expect(await field(/^business name/i)).toHaveValue("");
    expect(screen.getByLabelText(/^language/i)).toHaveValue(""); // the server's "en" default is not invented
    expect(screen.getByLabelText(/^forbidden topics/i)).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(/nothing saved for this location yet/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^business name/i)).toBeEnabled();
  });

  it("does not surface created_by_admin_id (always null; nothing is built around it)", async () => {
    serveContext(makeContext({ created_by_admin_id: "11111111-2222-3333-4444-555555555555" }));
    const { container } = renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    expect(container.innerHTML).not.toContain("11111111-2222-3333-4444-555555555555");
  });
});

describe("ContextForm — partial-merge saves (omit = unchanged, null = clear)", () => {
  it("editing one field sends ONLY that field — every other key is absent from the wire", async () => {
    serveContext(makeContext());
    const put = servePut((b) => HttpResponse.json(envelope(makeContext({ business_name: b.business_name as string }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    const name = await field(/^business name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Acme Roasters");
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ business_name: "Acme Roasters" });
    for (const untouched of ["category", "description", "language", "forbidden_topics", "sign_off"]) {
      expect(put.raw).not.toContain(untouched);
    }
    expect(put.raw).not.toContain("null");
  });

  it("clearing a field sends an explicit null for exactly that field", async () => {
    serveContext(makeContext());
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ category: null }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    await userEvent.clear(await field(/^category/i));
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.raw).toBe('{"category":null}');
  });

  it("list fields: editing sends the array; emptying sends null", async () => {
    serveContext(makeContext());
    const put = servePut(() => HttpResponse.json(envelope(makeContext())));
    renderWithClient(<ContextForm locationId="loc-1" />);

    const forbidden = await field(/^forbidden topics/i);
    fireEvent.change(forbidden, { target: { value: "politics\nreligion\n" } });
    await userEvent.clear(screen.getByLabelText(/^preferred phrases/i));
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ forbidden_topics: ["politics", "religion"], preferred_phrases: null });
  });

  it("existing language 'fr' cleared → PUT contains language: null (and only that)", async () => {
    serveContext(makeContext({ language: "fr" }));
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ language: "en" }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    const lang = await field(/^language/i);
    expect(lang).toHaveValue("fr");
    await userEvent.clear(lang);
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.raw).toBe('{"language":null}');
  });

  it("existing language 'fr' left untouched → PUT omits language", async () => {
    serveContext(makeContext({ language: "fr" }));
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ language: "fr", sign_off: "!" }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    await userEvent.type(await field(/^sign-off/i), "!");
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect("language" in put.body).toBe(false);
    expect(put.raw).not.toContain("language");
  });

  it("existing language 'fr' changed to 'de' → PUT contains language: \"de\"", async () => {
    serveContext(makeContext({ language: "fr" }));
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ language: "de" }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    const lang = await field(/^language/i);
    await userEvent.clear(lang);
    await userEvent.type(lang, "de");
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.raw).toBe('{"language":"de"}');
  });

  it("after a successful clear, the server's response ('en') is accepted as authoritative", async () => {
    serveContext(makeContext({ language: "fr" }));
    servePut(() => HttpResponse.json(envelope(makeContext({ language: "en" }))));
    const { client } = renderWithClient(<ContextForm locationId="loc-1" />);

    await userEvent.clear(await field(/^language/i));
    await userEvent.click(saveBtn());

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(screen.getByLabelText(/^language/i)).toHaveValue("en"); // not the empty string the user typed
    expect((client.getQueryData(qk.gmbContext("loc-1")) as GmbBusinessContext).language).toBe("en");
    expect(saveBtn()).toBeDisabled(); // re-baselined: nothing further to save
  });

  it("from an empty state, only what the user typed is sent — nothing invented", async () => {
    serveContext(null);
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ sign_off: "Cheers" }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    await userEvent.type(await field(/^sign-off/i), "Cheers");
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.raw).toBe('{"sign_off":"Cheers"}');
  });

  it("an unchanged form cannot be saved: button disabled and a forced submit sends no PUT", async () => {
    serveContext(makeContext());
    const put = servePut(() => HttpResponse.json(envelope(makeContext())));
    const { container } = renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    expect(saveBtn()).toBeDisabled();
    fireEvent.submit(container.querySelector("form")!);
    await new Promise((r) => setTimeout(r, 50));
    expect(put.calls).toBe(0);
  });

  it("whitespace-only edits to an empty field are not a change", async () => {
    serveContext(makeContext({ sign_off: null }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await userEvent.type(await field(/^sign-off/i), "   ");
    expect(saveBtn()).toBeDisabled();
  });

  it("after a successful save: form re-baselines to the response, shows success, and Save is disabled again", async () => {
    serveContext(makeContext());
    servePut(() => HttpResponse.json(envelope(makeContext({ business_name: "Acme Roasters" }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    const name = await field(/^business name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Acme Roasters");
    await userEvent.click(saveBtn());

    expect(await screen.findByRole("status")).toHaveTextContent(/business context saved/i);
    expect(screen.getByLabelText(/^business name/i)).toHaveValue("Acme Roasters");
    expect(saveBtn()).toBeDisabled();
  });

  it("Discard changes restores the server values without any request", async () => {
    serveContext(makeContext());
    const put = servePut(() => HttpResponse.json(envelope(makeContext())));
    renderWithClient(<ContextForm locationId="loc-1" />);
    const name = await field(/^business name/i);
    await userEvent.type(name, " X");
    await userEvent.click(screen.getByRole("button", { name: /discard changes/i }));
    expect(screen.getByLabelText(/^business name/i)).toHaveValue("Acme Coffee");
    expect(put.calls).toBe(0);
  });

  it("disables Save while saving and sends exactly one request even on a double click", async () => {
    serveContext(makeContext());
    const put = servePut(async () => {
      await delay(120);
      return HttpResponse.json(envelope(makeContext({ business_name: "Slow" })));
    });
    renderWithClient(<ContextForm locationId="loc-1" />);

    const name = await field(/^business name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Slow");
    await userEvent.click(saveBtn());
    const busy = await screen.findByRole("button", { name: /saving/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());
    expect(put.calls).toBe(1);
  });
});

describe("ContextForm — cache behaviour", () => {
  it("saving updates ONLY the context cache: automation and discovery caches untouched, no other request", async () => {
    serveContext(makeContext());
    servePut(() => HttpResponse.json(envelope(makeContext({ business_name: "Saved" }))));
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => requests.push(`${request.method} ${new URL(request.url).pathname}`));

    const { client } = renderWithClient(<ContextForm locationId="loc-1" />);
    const automation = makeAutomation();
    const locations = [makeLocation()];
    client.setQueryData(qk.gmbAutomation("loc-1"), automation);
    client.setQueryData(qk.gmbLocations("acc-1"), locations);
    const invalidated: unknown[] = [];
    const orig = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
      invalidated.push(a[0]);
      return orig(...a);
    }) as typeof client.invalidateQueries;

    const name = await field(/^business name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Saved");
    await userEvent.click(saveBtn());
    await screen.findByRole("status");

    expect((client.getQueryData(qk.gmbContext("loc-1")) as GmbBusinessContext).business_name).toBe("Saved");
    expect(client.getQueryData(qk.gmbAutomation("loc-1"))).toBe(automation);
    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBe(locations);
    expect(invalidated).toEqual([]);
    expect(requests).toEqual(["GET /api/v1/gmb/locations/loc-1/context", "PUT /api/v1/gmb/locations/loc-1/context"]);
  });
});

describe("ContextForm — errors", () => {
  async function editAndSave() {
    const cat = await field(/^category/i);
    await userEvent.clear(cat);
    await userEvent.type(cat, "Bakery");
    await userEvent.click(saveBtn());
  }

  it("load 404 → not-found state, no form", async () => {
    server.use(
      http.get(URL_, () =>
        HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
      ),
    );
    renderWithClient(<ContextForm locationId="loc-1" />);
    expect(await screen.findByText("Not found")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^business name/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/permission|forbidden/i)).not.toBeInTheDocument();
  });

  it("load 5xx → retryable error; NOT retried until the user clicks Try again", async () => {
    let calls = 0;
    server.use(
      http.get(URL_, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
          : HttpResponse.json(envelope(makeContext()));
      }),
    );
    renderWithClient(<ContextForm locationId="loc-1" />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/server had a problem/i);
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);

    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await field(/^business name/i)).toHaveValue("Acme Coffee");
    expect(calls).toBe(2);
  });

  it("422 field-level (FastAPI shape) → message on that input, no banner, edits preserved", async () => {
    serveContext(makeContext());
    servePut(() =>
      HttpResponse.json(
        errorEnvelope("Validation error", [{ field: "body.category", message: "Category is not recognised", type: "value_error" }]),
        { status: 422 },
      ),
    );
    renderWithClient(<ContextForm locationId="loc-1" />);
    await editAndSave();

    expect(await screen.findByText("Category is not recognised")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1); // the inline field error only
    expect(screen.getByLabelText(/^category/i)).toHaveValue("Bakery"); // text preserved
    expect(saveBtn()).toBeEnabled();
  });

  it("422 service-level ({code: VALIDATION_ERROR}) → banner with safe generic copy (GMB-HARDEN-2B: context has no real service-level validation path — every real Business Context 422 is field-level, BE-1 — so an unrecognized service-level message here is never shown raw)", async () => {
    serveContext(makeContext());
    servePut(() =>
      HttpResponse.json(errorEnvelope("Invalid context", [{ code: "VALIDATION_ERROR", message: "some_new_backend_reason" }]), {
        status: 422,
      }),
    );
    renderWithClient(<ContextForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByRole("alert")).toHaveTextContent("Some details weren't accepted. Please review and try again.");
    expect(screen.queryByText(/some_new_backend_reason/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^category/i)).toHaveValue("Bakery");
  });

  it("404 on save → not-found copy (never a permissions message); not retried", async () => {
    serveContext(makeContext());
    const put = servePut(() =>
      HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
    );
    renderWithClient(<ContextForm locationId="loc-1" />);
    await editAndSave();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't find that/i);
    expect(alert).not.toHaveTextContent(/permission|forbidden/i);
    await new Promise((r) => setTimeout(r, 100));
    expect(put.calls).toBe(1);
  });

  it("429 → rate-limit message, not auto-resent, and the user can retry manually", async () => {
    serveContext(makeContext());
    let n = 0;
    const put = servePut(() => {
      n++;
      return n === 1
        ? HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 })
        : HttpResponse.json(envelope(makeContext({ category: "Bakery" })));
    });
    renderWithClient(<ContextForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 150));
    expect(put.calls).toBe(1);

    await userEvent.click(saveBtn());
    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(put.calls).toBe(2);
  });

  it("5xx → generic server message; network failure → offline message; neither auto-retried", async () => {
    serveContext(makeContext());
    let n = 0;
    const put = servePut(() => {
      n++;
      return n === 1
        ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
        : HttpResponse.error();
    });
    renderWithClient(<ContextForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);

    await userEvent.click(saveBtn());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/offline/i));
    await new Promise((r) => setTimeout(r, 100));
    expect(put.calls).toBe(2);
  });
});
