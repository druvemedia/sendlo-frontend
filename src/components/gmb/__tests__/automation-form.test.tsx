import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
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
import { AutomationForm } from "@/components/gmb/automation-form";
import type { GmbAutomationSettings } from "@/types/gmb";

const URL_ = `${GMB_BASE}/gmb/locations/loc-1/automation`;

function serveSettings(s: GmbAutomationSettings) {
  server.use(http.get(URL_, () => HttpResponse.json(envelope(s))));
}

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

/** Echoes the PUT back as the saved settings, like the real endpoint. */
const echo = (b: Record<string, unknown>) => HttpResponse.json(envelope({ gmb_location_id: "loc-1", ...b }));

const min = () => screen.getByLabelText(/^minimum rating/i) as HTMLInputElement;
const max = () => screen.getByLabelText(/^maximum rating/i) as HTMLInputElement;
const toggle = () => screen.getByRole("checkbox", { name: /automation enabled/i });
const saveBtn = () => screen.getByRole("button", { name: /save automation settings|saving/i });

async function setNumber(input: HTMLInputElement, value: string) {
  await userEvent.clear(input);
  if (value !== "") await userEvent.type(input, value);
}

beforeEach(() => setAuthenticated());
afterEach(() => server.events.removeAllListeners());

describe("AutomationForm — populating", () => {
  it("shows the server's values (disabled, 2–4)", async () => {
    serveSettings(makeAutomation());
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    expect(toggle()).not.toBeChecked();
    expect(min()).toHaveValue(2);
    expect(max()).toHaveValue(4);
    expect(saveBtn()).toBeDisabled();
  });

  it("shows an enabled server state as checked", async () => {
    serveSettings(makeAutomation({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 }));
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    expect(toggle()).toBeChecked();
    expect(min()).toHaveValue(3);
    expect(max()).toHaveValue(5);
  });
});

describe("AutomationForm — full-replacement saves", () => {
  it("changing only the minimum still sends the COMPLETE object (status + both bounds)", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);

    await setNumber(min(), "1");
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ status: "AUTOMATION_DISABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 4 });
    expect(Object.keys(put.body)).toHaveLength(3);
  });

  it("toggling the status sends the new status together with the untouched ratings", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);

    await userEvent.click(toggle());
    expect(toggle()).toBeChecked();
    await userEvent.click(saveBtn());

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 2, auto_reply_max_rating: 4 });
  });

  it("toggling an enabled setting off sends AUTOMATION_DISABLED with both ratings", async () => {
    serveSettings(makeAutomation({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 5 }));
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    await userEvent.click(toggle());
    await userEvent.click(saveBtn());
    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ status: "AUTOMATION_DISABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 5 });
  });

  it("an ordinary (non-default) save goes straight through — no confirmation dialog", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    await setNumber(max(), "5");
    await userEvent.click(saveBtn());
    await waitFor(() => expect(put.calls).toBe(1));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("never sends an empty or partial object: an unchanged form cannot be saved", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    expect(saveBtn()).toBeDisabled();
    await userEvent.click(saveBtn());
    await new Promise((r) => setTimeout(r, 50));
    expect(put.calls).toBe(0);
  });

  it("after saving, the form re-baselines to the response and shows success", async () => {
    serveSettings(makeAutomation());
    servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    await setNumber(min(), "1");
    await userEvent.click(saveBtn());
    expect(await screen.findByRole("status")).toHaveTextContent(/automation settings saved/i);
    expect(min()).toHaveValue(1);
    expect(saveBtn()).toBeDisabled();
  });

  it("Save is disabled while saving, and a double click sends one request", async () => {
    serveSettings(makeAutomation());
    const put = servePut(async (b) => {
      await delay(120);
      return echo(b);
    });
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    await setNumber(min(), "1");
    await userEvent.click(saveBtn());
    const busy = await screen.findByRole("button", { name: /saving/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    await screen.findByRole("status");
    expect(put.calls).toBe(1);
  });
});

describe("AutomationForm — default-reset confirmation", () => {
  async function editToDefaults() {
    // server: DISABLED 2–4  →  user makes it exactly the defaults (ENABLED 3–5)
    await screen.findByLabelText(/^minimum rating/i);
    await userEvent.click(toggle());
    await setNumber(min(), "3");
    await setNumber(max(), "5");
    await userEvent.click(saveBtn());
  }

  it("asks for confirmation when the outgoing payload equals the defaults, and sends nothing yet", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editToDefaults();

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/reset to default settings/i);
    expect(put.calls).toBe(0);
  });

  it("Cancel sends no request and keeps the user's edits", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editToDefaults();

    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50));
    expect(put.calls).toBe(0);
    expect(min()).toHaveValue(3);
    expect(toggle()).toBeChecked();
  });

  it("Confirm sends the complete default object", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editToDefaults();

    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /reset to defaults/i }));

    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 });
    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
  });

  it("does not ask when the settings already ARE the defaults and nothing changed", async () => {
    serveSettings(makeAutomation({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 }));
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    expect(saveBtn()).toBeDisabled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(put.calls).toBe(0);
  });
});

describe("AutomationForm — client-side validation (backend stays authoritative)", () => {
  async function trySave(minVal: string, maxVal: string) {
    await screen.findByLabelText(/^minimum rating/i);
    await setNumber(min(), minVal);
    await setNumber(max(), maxVal);
    await userEvent.click(saveBtn());
  }

  it.each([
    ["min below 1", "0", "4"],
    ["min above 5", "6", "6"],
    ["max above 5", "2", "6"],
    ["max below 1", "1", "0"],
    ["a non-integer", "2.5", "4"],
    ["an empty minimum", "", "4"],
    ["an empty maximum", "2", ""],
  ])("%s → inline error, no request", async (_l, minVal, maxVal) => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await trySave(minVal, maxVal);
    expect((await screen.findAllByText(/whole number from 1 to 5/i)).length).toBeGreaterThan(0);
    expect(put.calls).toBe(0);
  });

  it("min greater than max → error on the maximum, no request", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await trySave("5", "3");
    expect(await screen.findByText(/maximum rating can't be lower than the minimum/i)).toBeInTheDocument();
    expect(put.calls).toBe(0);
  });

  it("min equal to max is allowed", async () => {
    serveSettings(makeAutomation());
    const put = servePut(echo);
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await trySave("4", "4");
    await waitFor(() => expect(put.calls).toBe(1));
    expect(put.body).toEqual({ status: "AUTOMATION_DISABLED", auto_reply_min_rating: 4, auto_reply_max_rating: 4 });
  });

  it("the number inputs declare the 1–5 whole-number range", async () => {
    serveSettings(makeAutomation());
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    for (const el of [min(), max()]) {
      expect(el).toHaveAttribute("min", "1");
      expect(el).toHaveAttribute("max", "5");
      expect(el).toHaveAttribute("step", "1");
    }
  });
});

describe("AutomationForm — cache behaviour", () => {
  it("saving updates ONLY the automation cache: context and discovery untouched, no other request", async () => {
    serveSettings(makeAutomation());
    servePut(echo);
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => requests.push(`${request.method} ${new URL(request.url).pathname}`));

    const { client } = renderWithClient(<AutomationForm locationId="loc-1" />);
    const context = makeContext();
    const locations = [makeLocation()];
    client.setQueryData(qk.gmbContext("loc-1"), context);
    client.setQueryData(qk.gmbLocations("acc-1"), locations);
    const invalidated: unknown[] = [];
    const orig = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
      invalidated.push(a[0]);
      return orig(...a);
    }) as typeof client.invalidateQueries;

    await screen.findByLabelText(/^minimum rating/i);
    await setNumber(min(), "1");
    await userEvent.click(saveBtn());
    await screen.findByRole("status");

    expect(client.getQueryData(qk.gmbAutomation("loc-1"))).toMatchObject({ auto_reply_min_rating: 1 });
    expect(client.getQueryData(qk.gmbContext("loc-1"))).toBe(context);
    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBe(locations);
    expect(invalidated).toEqual([]);
    expect(requests).toEqual(["GET /api/v1/gmb/locations/loc-1/automation", "PUT /api/v1/gmb/locations/loc-1/automation"]);
  });
});

describe("AutomationForm — errors", () => {
  async function editAndSave() {
    await screen.findByLabelText(/^minimum rating/i);
    await setNumber(min(), "1");
    await userEvent.click(saveBtn());
  }

  it("load 404 → not-found state, no form", async () => {
    server.use(
      http.get(URL_, () =>
        HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
      ),
    );
    renderWithClient(<AutomationForm locationId="loc-1" />);
    expect(await screen.findByText("Not found")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^minimum rating/i)).not.toBeInTheDocument();
  });

  it("load 5xx → retryable; not retried until the user clicks", async () => {
    let calls = 0;
    server.use(
      http.get(URL_, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
          : HttpResponse.json(envelope(makeAutomation()));
      }),
    );
    renderWithClient(<AutomationForm locationId="loc-1" />);
    const alert = await screen.findByRole("alert");
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    await screen.findByLabelText(/^minimum rating/i);
    expect(calls).toBe(2);
  });

  it("422 field-level → inline on that input (status maps to the toggle), edits preserved", async () => {
    serveSettings(makeAutomation());
    servePut(() =>
      HttpResponse.json(
        errorEnvelope("Validation error", [
          { field: "body.auto_reply_min_rating", message: "Must be at most the maximum", type: "value_error" },
        ]),
        { status: 422 },
      ),
    );
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByText("Must be at most the maximum")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(min()).toHaveValue(1);
  });

  it("422 field-level on `status` shows under the toggle", async () => {
    serveSettings(makeAutomation());
    servePut(() =>
      HttpResponse.json(errorEnvelope("Validation error", [{ field: "body.status", message: "Unknown status", type: "enum" }]), {
        status: 422,
      }),
    );
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByText("Unknown status")).toBeInTheDocument();
  });

  it("422 service-level → banner with owner-facing copy (GMB-HARDEN-2B: the real backend message, mapped)", async () => {
    serveSettings(makeAutomation());
    servePut(() =>
      HttpResponse.json(
        errorEnvelope("Invalid", [
          { code: "VALIDATION_ERROR", message: "auto_reply_min_rating must be <= auto_reply_max_rating" },
        ]),
        { status: 422 },
      ),
    );
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByRole("alert")).toHaveTextContent("The minimum rating can't be higher than the maximum rating.");
  });

  it("404 on save → not-found copy, never a permission message; not retried", async () => {
    serveSettings(makeAutomation());
    const put = servePut(() =>
      HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
    );
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editAndSave();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't find that/i);
    expect(alert).not.toHaveTextContent(/permission|forbidden/i);
    await new Promise((r) => setTimeout(r, 100));
    expect(put.calls).toBe(1);
  });

  it("429 → rate-limit message, not auto-resent, manual retry works", async () => {
    serveSettings(makeAutomation());
    let n = 0;
    const put = servePut((b) => {
      n++;
      return n === 1
        ? HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 })
        : echo(b);
    });
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 150));
    expect(put.calls).toBe(1);
    await userEvent.click(saveBtn());
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(put.calls).toBe(2);
  });

  it("5xx and network failure → friendly messages, never auto-retried", async () => {
    serveSettings(makeAutomation());
    let n = 0;
    const put = servePut(() => {
      n++;
      return n === 1
        ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
        : HttpResponse.error();
    });
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await editAndSave();
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
    await userEvent.click(saveBtn());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/offline/i));
    await new Promise((r) => setTimeout(r, 100));
    expect(put.calls).toBe(2);
  });

  it("a failed reset-to-defaults save surfaces the error and closes the dialog, without retrying", async () => {
    serveSettings(makeAutomation());
    const put = servePut(() => HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 }));
    renderWithClient(<AutomationForm locationId="loc-1" />);
    await screen.findByLabelText(/^minimum rating/i);
    await userEvent.click(toggle());
    await setNumber(min(), "3");
    await setNumber(max(), "5");
    await userEvent.click(saveBtn());
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /reset to defaults/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
    await new Promise((r) => setTimeout(r, 100));
    expect(put.calls).toBe(1);
  });
});
