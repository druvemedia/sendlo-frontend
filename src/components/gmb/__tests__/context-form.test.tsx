import { useState } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
// The real Base UI popover can't open in jsdom (it needs layout) — same established workaround used
// throughout this suite for any component embedding `GmbTimezoneSelect`/`Combobox`.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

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
import { PostScheduleDialog } from "@/components/gmb/post-schedule-dialog";
import { PostSeriesFormDialog } from "@/components/gmb/post-series-form";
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

/** Opens the business-timezone combobox, searches, and picks a zone — same pattern the schedule/series
 * dialog tests already use for the identical `GmbTimezoneSelect` control. */
async function pickTimezone(search: string, name: RegExp) {
  await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
  const box = await screen.findByRole("combobox", { name: /search timezones/i });
  await userEvent.type(box, search);
  await userEvent.click(await screen.findByRole("option", { name }));
}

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

/* ==================================================================== GMB-10H-6: business timezone */

describe("ContextForm — timezone: loading and populating", () => {
  it("populates the timezone control from the saved IANA zone", async () => {
    serveContext(makeContext({ time_zone: "America/New_York" }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York");
  });

  it("null (never set) shows the unset placeholder, never a browser or hardcoded zone", async () => {
    serveContext(makeContext({ time_zone: null }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent(/select a timezone/i);
    expect(screen.queryByRole("button", { name: /^clear$/i })).not.toBeInTheDocument();
  });

  it("data: null (nothing saved at all) also leaves the timezone unset", async () => {
    serveContext(null);
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent(/select a timezone/i);
  });
});

describe("ContextForm — timezone: UI and interaction", () => {
  it("searching and picking a zone works like the schedule/series dialogs' own timezone control", async () => {
    serveContext(makeContext({ time_zone: null }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("New York", /america\/new york/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York");
    expect(saveBtn()).toBeEnabled();
  });

  it("keyboard selection (ArrowDown + Enter) works, same as the standalone GmbTimezoneSelect", async () => {
    serveContext(makeContext({ time_zone: null }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
    const box = await screen.findByRole("combobox", { name: /search timezones/i });
    await userEvent.type(box, "New York");
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York");
  });

  it("a Clear affordance appears only once a zone is set, and resets it to unset", async () => {
    serveContext(makeContext({ time_zone: "UTC" }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    const clear = screen.getByRole("button", { name: /^clear$/i });
    await userEvent.click(clear);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent(/select a timezone/i);
    expect(screen.queryByRole("button", { name: /^clear$/i })).not.toBeInTheDocument();
    expect(saveBtn()).toBeEnabled();
  });

  it("the accessible label is associated correctly and every other field remains functional alongside it", async () => {
    serveContext(makeContext());
    renderWithClient(<ContextForm locationId="loc-1" />);
    expect(await screen.findByText("Timezone")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /business timezone/i })).toBeInTheDocument();
    // Editing an unrelated field still works exactly as before.
    const name = await field(/^business name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Acme Roasters");
    expect(name).toHaveValue("Acme Roasters");
  });

  it("the browser-timezone suggestion never fires on its own — using it is an explicit click, same as GmbTimezoneSelect's own contract", async () => {
    serveContext(makeContext({ time_zone: "America/New_York" }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    // Off-screen assertion only: this proves the field renders through the SAME `GmbTimezoneSelect`
    // (with `showBrowserSuggestion`) rather than a second, bespoke control — its own dedicated test file
    // (`timezone-select.test.tsx`) already proves the suggestion itself is never auto-applied.
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York");
  });
});

describe("ContextForm — timezone: partial-merge saves", () => {
  it("picking a zone from unset sends ONLY time_zone", async () => {
    serveContext(makeContext({ time_zone: null }));
    const put = servePut((b) => HttpResponse.json(envelope(makeContext({ time_zone: b.time_zone as string }))));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("New York", /america\/new york/i);
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.raw).toBe('{"time_zone":"America/New_York"}');
  });

  it("clearing an existing zone sends an explicit time_zone: null", async () => {
    serveContext(makeContext({ time_zone: "UTC" }));
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ time_zone: null }))));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await userEvent.click(screen.getByRole("button", { name: /^clear$/i }));
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.raw).toBe('{"time_zone":null}');
  });

  it("leaving the timezone untouched while editing another field omits time_zone entirely", async () => {
    serveContext(makeContext({ time_zone: "UTC", sign_off: null }));
    const put = servePut((b) => HttpResponse.json(envelope(makeContext({ time_zone: "UTC", sign_off: b.sign_off as string }))));
    renderWithClient(<ContextForm locationId="loc-1" />);

    await userEvent.type(await field(/^sign-off/i), "Cheers");
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ sign_off: "Cheers" });
    expect(put.raw).not.toContain("time_zone");
  });

  it("after a successful save, the returned context re-baselines the control and the cache — no second GET", async () => {
    serveContext(makeContext({ time_zone: null }));
    servePut(() => HttpResponse.json(envelope(makeContext({ time_zone: "Europe/Paris" }))));
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => requests.push(`${request.method} ${new URL(request.url).pathname}`));
    const { client } = renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("Paris", /europe\/paris/i);
    await userEvent.click(saveBtn());

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("Europe/Paris");
    expect((client.getQueryData(qk.gmbContext("loc-1")) as GmbBusinessContext).time_zone).toBe("Europe/Paris");
    expect(saveBtn()).toBeDisabled(); // re-baselined: nothing further to save
    expect(requests).toEqual(["GET /api/v1/gmb/locations/loc-1/context", "PUT /api/v1/gmb/locations/loc-1/context"]);
  });
});

describe("ContextForm — timezone: reset/cancel and re-entry", () => {
  it("Discard changes restores the saved zone without sending a request", async () => {
    serveContext(makeContext({ time_zone: "UTC" }));
    const put = servePut(() => HttpResponse.json(envelope(makeContext({ time_zone: "America/New_York" }))));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("New York", /america\/new york/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York");
    await userEvent.click(screen.getByRole("button", { name: /discard changes/i }));

    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("UTC");
    expect(put.calls).toBe(0);
  });

  it("clearing then discarding restores the previously-saved zone, not unset", async () => {
    serveContext(makeContext({ time_zone: "UTC" }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);

    await userEvent.click(screen.getByRole("button", { name: /^clear$/i }));
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent(/select a timezone/i);
    await userEvent.click(screen.getByRole("button", { name: /discard changes/i }));
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("UTC");
  });

  it("re-entering the location (a fresh mount) shows the saved zone, and null stays null", async () => {
    serveContext(makeContext({ time_zone: "Asia/Dubai" }));
    const { unmount } = renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("Asia/Dubai");
    unmount();

    serveContext(makeContext({ time_zone: null }));
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent(/select a timezone/i);
  });
});

describe("ContextForm — timezone: errors", () => {
  it("422 field-level error lands on the timezone field, not a banner, and the picked value survives", async () => {
    serveContext(makeContext({ time_zone: null }));
    servePut(() =>
      HttpResponse.json(
        errorEnvelope("Validation error", [{ field: "body.time_zone", message: "time_zone must be a valid IANA timezone name such as 'Asia/Kolkata'", type: "value_error" }]),
        { status: 422 },
      ),
    );
    renderWithClient(<ContextForm locationId="loc-1" />);
    await field(/^business name/i);
    await pickTimezone("New York", /america\/new york/i);
    await userEvent.click(saveBtn());

    expect(await screen.findByText("time_zone must be a valid IANA timezone name such as 'Asia/Kolkata'")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1); // the inline field error only, no banner
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York"); // preserved, never falls back
  });
});

/* ============================================ GMB-10H-6: schedule/series create-mode integration */

/** Mounts the business-context form alongside a controlled schedule dialog sharing the SAME cache —
 * proves the "practical reason for adding the field" end to end without any new plumbing: both read
 * `qk.gmbContext(locationId)` through the existing `useGmbContext` hook. */
function ScheduleIntegrationHarness({ locationId }: { locationId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <ContextForm locationId={locationId} />
      <button type="button" onClick={() => setOpen(true)}>
        Open schedule dialog
      </button>
      <PostScheduleDialog postId="post-1" locationId={locationId} mode="create" schedule={null} open={open} onOpenChange={setOpen} />
    </div>
  );
}

function SeriesIntegrationHarness({ locationId }: { locationId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <ContextForm locationId={locationId} />
      <button type="button" onClick={() => setOpen(true)}>
        Open series form
      </button>
      <PostSeriesFormDialog
        locationId={locationId}
        mode="create"
        series={null}
        open={open}
        onOpenChange={setOpen}
        onSaved={() => setOpen(false)}
      />
    </div>
  );
}

describe("GMB-10H-6 — saved context timezone becomes the schedule/series create-mode default", () => {
  it("a newly saved context timezone becomes the one-time schedule dialog's create-mode default", async () => {
    serveContext(makeContext({ time_zone: null }));
    servePut(() => HttpResponse.json(envelope(makeContext({ time_zone: "America/New_York" }))));
    renderWithClient(<ScheduleIntegrationHarness locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("New York", /america\/new york/i);
    await userEvent.click(saveBtn());
    await screen.findByRole("status");

    await userEvent.click(screen.getByRole("button", { name: /open schedule dialog/i }));
    const dialog = await screen.findByRole("dialog", { name: /schedule this post/i });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: /schedule timezone/i })).toHaveTextContent("America/New York"),
    );
  });

  it("a newly saved context timezone becomes the recurring-series form's create-mode default", async () => {
    serveContext(makeContext({ time_zone: null }));
    servePut(() => HttpResponse.json(envelope(makeContext({ time_zone: "Europe/Paris" }))));
    renderWithClient(<SeriesIntegrationHarness locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("Paris", /europe\/paris/i);
    await userEvent.click(saveBtn());
    await screen.findByRole("status");

    await userEvent.click(screen.getByRole("button", { name: /open series form/i }));
    const dialog = await screen.findByRole("dialog", { name: /create a recurring series/i });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: /series timezone/i })).toHaveTextContent("Europe/Paris"),
    );
  });

  it("a null context timezone leaves both the schedule dialog and the series form unset — never an invented default", async () => {
    serveContext(makeContext({ time_zone: null }));
    renderWithClient(<ScheduleIntegrationHarness locationId="loc-1" />);
    await field(/^business name/i);

    await userEvent.click(screen.getByRole("button", { name: /open schedule dialog/i }));
    const dialog = await screen.findByRole("dialog", { name: /schedule this post/i });
    expect(within(dialog).getByRole("button", { name: /schedule timezone/i })).toHaveTextContent(/select a timezone/i);
  });

  it("saving the context timezone triggers no extra request beyond the one PUT — schedule/series read it from the shared cache", async () => {
    serveContext(makeContext({ time_zone: null }));
    servePut(() => HttpResponse.json(envelope(makeContext({ time_zone: "UTC" }))));
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => requests.push(`${request.method} ${new URL(request.url).pathname}`));
    renderWithClient(<ScheduleIntegrationHarness locationId="loc-1" />);
    await field(/^business name/i);

    await pickTimezone("UTC", /^utc$/i);
    await userEvent.click(saveBtn());
    await screen.findByRole("status");

    await userEvent.click(screen.getByRole("button", { name: /open schedule dialog/i }));
    await screen.findByRole("dialog", { name: /schedule this post/i });

    expect(requests.filter((r) => r.includes("/context"))).toEqual([
      "GET /api/v1/gmb/locations/loc-1/context",
      "PUT /api/v1/gmb/locations/loc-1/context",
    ]); // opening the dialog never re-fetched — it read the cache the save already updated
  });
});

describe("GMB-10H-6 — regression: existing series/schedule create-mode timezone-from-context tests still hold", () => {
  it("makeSeries()/makeContext() factories remain compatible with a plain create-mode series form (no series-form regression)", async () => {
    serveContext(makeContext({ time_zone: "Asia/Dubai" }));
    renderWithClient(
      <PostSeriesFormDialog
        locationId="loc-1"
        mode="create"
        series={null}
        open
        onOpenChange={() => {}}
        onSaved={() => {}}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /series timezone/i })).toHaveTextContent("Asia/Dubai"),
    );
  });
});
