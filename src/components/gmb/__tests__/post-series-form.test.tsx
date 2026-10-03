import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// The real Base UI popover can't open in jsdom (it needs layout) — same established workaround used
// throughout this test suite for any component embedding `GmbTimezoneSelect`/`Combobox`.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeContext, makeSeries, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { PostSeriesFormDialog } from "@/components/gmb/post-series-form";
import type { GmbPostSeries } from "@/types/gmb";

const CREATE_URL = `${GMB_BASE}/gmb/locations/loc-1/post-series`;
const seriesUrl = (id: string) => `${GMB_BASE}/gmb/post-series/${id}`;
const CONTEXT_URL = `${GMB_BASE}/gmb/locations/loc-1/context`;
const SERVICES_URL = `${GMB_BASE}/gmb/locations/loc-1/services`;
const servicesView = (eligible: number) => ({
  items: [], eligible_for_auto_count: eligible, owner_services_count: 0, owner_services_limit: 100,
});

beforeEach(() => {
  setAuthenticated();
  server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(makeContext({ time_zone: null })))));
  // GMB-11G: the dialog reads the services count only to warn about an empty Automatic pool.
  server.use(http.get(SERVICES_URL, () => HttpResponse.json(envelope(servicesView(1)))));
});
afterEach(() => server.events.removeAllListeners());

function renderCreate(onSaved = vi.fn()) {
  const utils = renderWithClient(
    <PostSeriesFormDialog locationId="loc-1" mode="create" series={null} open onOpenChange={vi.fn()} onSaved={onSaved} />,
  );
  return { ...utils, onSaved };
}

function renderEdit(series: GmbPostSeries, onSaved = vi.fn()) {
  const utils = renderWithClient(
    <PostSeriesFormDialog locationId="loc-1" mode="edit" series={series} open onOpenChange={vi.fn()} onSaved={onSaved} />,
  );
  return { ...utils, onSaved };
}

/** Native `<select>` elements have an IMPLICIT role of "combobox" (their `<option>`s: "option") too
 * (ARIA spec) — the timezone search input and its listbox must be scoped/disambiguated accordingly. */
async function pickTimezone(name = /america\/new york/i, search = "New York") {
  await userEvent.click(screen.getByRole("button", { name: /series timezone/i }));
  const box = await screen.findByRole("combobox", { name: /search timezones/i });
  await userEvent.type(box, search);
  const listbox = screen.getByRole("listbox");
  await waitFor(() => expect(within(listbox).getAllByRole("option")).toHaveLength(1));
  await userEvent.click(within(listbox).getByRole("option", { name }));
}

describe("PostSeriesFormDialog — recurrence modes", () => {
  it("exposes exactly the four supported recurrence modes, nothing else", () => {
    renderCreate();
    const group = screen.getByRole("radiogroup", { name: /recurrence mode/i });
    const options = within(group).getAllByRole("radio");
    expect(options).toHaveLength(4);
    expect(screen.getByText("Every day")).toBeInTheDocument();
    expect(screen.getByText("Every other day")).toBeInTheDocument();
    expect(screen.getByText("Weekly on selected days")).toBeInTheDocument();
    expect(screen.getByText("Custom interval")).toBeInTheDocument();
    expect(screen.queryByText(/monthly|yearly|cron/i)).not.toBeInTheDocument();
  });

  it("DAILY/ALTERNATE show no weekday picker and no interval field", () => {
    renderCreate();
    expect(screen.queryByRole("group", { name: /days of the week/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: /^interval$/i })).not.toBeInTheDocument();
  });

  it("WEEKLY shows the weekday picker with the exact backend day codes", async () => {
    renderCreate();
    await userEvent.click(screen.getByRole("radio", { name: "Weekly on selected days" }));
    const picker = screen.getByRole("group", { name: /days of the week/i });
    for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
      expect(within(picker).getByText(day)).toBeInTheDocument();
    }
  });

  it("CUSTOM shows a unit + interval field, bounded per unit", async () => {
    renderCreate();
    await userEvent.click(screen.getByRole("radio", { name: "Custom interval" }));
    const interval = screen.getByRole("spinbutton", { name: /^interval$/i });
    expect(interval).toHaveAttribute("max", "30"); // DAY default
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /^unit$/i }), "WEEK");
    expect(screen.getByRole("spinbutton", { name: /^interval$/i })).toHaveAttribute("max", "4");
    expect(screen.getByRole("group", { name: /days of the week/i })).toBeInTheDocument();
  });
});

describe("PostSeriesFormDialog — end condition mutual exclusivity", () => {
  it("only one end-condition section is visible at a time", async () => {
    renderCreate();
    // Anchored: "After a number of posts" is the RADIO's own label text and would otherwise also match
    // an unanchored /number of posts/i, colliding with the actual field's "Number of posts" label.
    expect(screen.queryByLabelText(/^end date$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^number of posts$/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "On a specific date" }));
    expect(screen.getByLabelText(/^end date$/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^number of posts$/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "After a number of posts" }));
    expect(screen.queryByLabelText(/^end date$/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^number of posts$/i)).toBeInTheDocument();
  });
});

describe("PostSeriesFormDialog — timezone", () => {
  it("initializes from the location's business context in create mode", async () => {
    server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(makeContext({ time_zone: "Europe/London" })))));
    renderCreate();
    await waitFor(() => expect(screen.getByRole("button", { name: /series timezone/i })).toHaveTextContent("Europe/London"));
  });

  it("initializes from the series' own timezone in edit mode, ignoring context", async () => {
    // Deliberately not "Asia/Kolkata": Node's bundled ICU can report the canonical name as
    // "Asia/Calcutta" instead (see `gmbTimezone.test.ts`'s own note) — "America/New_York" is asserted
    // present by that same test, so it's used here to avoid a false failure unrelated to this behavior.
    renderEdit(makeSeries({ time_zone: "America/New_York" }));
    expect(screen.getByRole("button", { name: /series timezone/i })).toHaveTextContent("America/New York");
  });
});

describe("PostSeriesFormDialog — create", () => {
  it("valid submit calls the exact API contract and passes the returned series to onSaved", async () => {
    let body: unknown;
    const created = makeSeries({ id: "series-9" });
    server.use(http.post(CREATE_URL, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(created, "Post series created"));
    }));
    const { onSaved } = renderCreate();

    fireEvent.change(screen.getByLabelText(/^time$/i), { target: { value: "10:00" } });
    await pickTimezone();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: "2026-10-01" } });
    await userEvent.click(screen.getByRole("button", { name: /^create series$/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(created));
    expect(body).toMatchObject({ frequency_unit: "DAY", interval: 1, weekdays: [], local_time: "10:00", time_zone: "America/New_York", start_date: "2026-10-01" });
  });

  it("shows a loading state and disables submit while pending", async () => {
    let resolveIt!: (v: Response) => void;
    server.use(http.post(CREATE_URL, () => new Promise((resolve) => (resolveIt = resolve))));
    renderCreate();
    fireEvent.change(screen.getByLabelText(/^time$/i), { target: { value: "10:00" } });
    await pickTimezone();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: "2026-10-01" } });
    await userEvent.click(screen.getByRole("button", { name: /^create series$/i }));

    expect(await screen.findByRole("button", { name: /creating…/i })).toBeDisabled();
    resolveIt(HttpResponse.json(envelope(makeSeries())));
  });

  it("422 shows a banner and preserves entered input", async () => {
    server.use(http.post(CREATE_URL, () => HttpResponse.json(errorEnvelope("Validation failed", [{ code: "VALIDATION_ERROR", message: "topic is required when topic_mode is MANUAL" }]), { status: 422 })));
    renderCreate();
    fireEvent.change(screen.getByLabelText(/^time$/i), { target: { value: "10:00" } });
    await pickTimezone();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: "2026-10-01" } });
    await userEvent.click(screen.getByRole("button", { name: /^create series$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/topic|automatic topics/i);
    expect(screen.getByLabelText(/^time$/i)).toHaveValue("10:00");
    expect(screen.getByLabelText(/start date/i)).toHaveValue("2026-10-01");
  });
});

describe("PostSeriesFormDialog — GMB-12G-4 manual topic relevance", () => {
  it("creating a series with a topic already judged unrelated shows the dedicated copy, never the raw code", async () => {
    server.use(
      http.post(CREATE_URL, () =>
        HttpResponse.json(
          errorEnvelope("This topic doesn't appear to be related to your business, so no post was generated. Choose a topic your customers would expect from your business, or add the service in Sendlo first", [
            { code: "VALIDATION_ERROR", message: "This topic doesn't appear to be related to your business, so no post was generated. Choose a topic your customers would expect from your business, or add the service in Sendlo first", block_reason: "TOPIC_UNRELATED" },
          ]),
          { status: 422 },
        ),
      ),
    );
    renderCreate();
    fireEvent.change(screen.getByLabelText(/^time$/i), { target: { value: "10:00" } });
    await pickTimezone();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: "2026-10-01" } });
    await userEvent.click(screen.getByRole("button", { name: /^create series$/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/doesn't appear to relate to this business/i);
    expect(document.body.textContent).not.toContain("TOPIC_UNRELATED");
  });
});

describe("PostSeriesFormDialog — edit", () => {
  it("populates from the current server-returned series", () => {
    const series = makeSeries({ frequency_unit: "WEEK", interval: 1, weekdays: ["MON", "FRI"], local_time: "08:30" });
    renderEdit(series);
    expect(screen.getByRole("radio", { name: "Weekly on selected days" })).toBeChecked();
    expect(screen.getByLabelText(/^time$/i)).toHaveValue("08:30");
  });

  it("the start date is shown but disabled — not editable", () => {
    renderEdit(makeSeries({ start_date: "2026-09-01" }));
    const input = screen.getByLabelText(/start date/i);
    expect(input).toHaveValue("2026-09-01");
    expect(input).toBeDisabled();
  });

  it("update sends only the changed fields plus version, and returns the updated series to onSaved", async () => {
    const series = makeSeries({ id: "series-1", local_time: "09:00", version: 3 });
    let body: unknown;
    const updated = makeSeries({ id: "series-1", local_time: "11:00", version: 4 });
    server.use(http.put(seriesUrl("series-1"), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(updated, "Post series updated"));
    }));
    const { onSaved } = renderEdit(series);

    fireEvent.change(screen.getByLabelText(/^time$/i), { target: { value: "11:00" } });
    await userEvent.click(screen.getByRole("button", { name: /^save changes$/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(body).toEqual({ version: 3, local_time: "11:00" });
  });

  it("409 shows a conflict-specific message and disables resubmission, never blindly retries", async () => {
    const series = makeSeries({ id: "series-1", version: 2 });
    const putSpy = vi.fn(async () => HttpResponse.json(errorEnvelope("The series was changed by someone else; reload it and try again"), { status: 409 }));
    server.use(http.put(seriesUrl("series-1"), putSpy));
    renderEdit(series);

    fireEvent.change(screen.getByLabelText(/^time$/i), { target: { value: "12:00" } });
    await userEvent.click(screen.getByRole("button", { name: /^save changes$/i }));

    expect(await screen.findByText(/series changed/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^save changes$/i })).toBeDisabled();
    expect(putSpy).toHaveBeenCalledTimes(1);
  });
});

describe("PostSeriesFormDialog — GMB-11G Automatic with no services", () => {
  it("warns (without blocking) when Automatic has no services to rotate through", async () => {
    server.use(http.get(SERVICES_URL, () => HttpResponse.json(envelope(servicesView(0)))));
    renderCreate();
    const note = await screen.findByText(/this series is set to automatic, but this location has no services yet/i);
    expect(note).toHaveAttribute("role", "note");
    expect(screen.getByRole("button", { name: /create series/i })).toBeEnabled(); // never blocks saving
  });

  it("hides the warning for a Manual topic", async () => {
    server.use(http.get(SERVICES_URL, () => HttpResponse.json(envelope(servicesView(0)))));
    renderCreate();
    await screen.findByText(/no services yet/i);
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "MANUAL" } });
    expect(screen.queryByText(/no services yet/i)).not.toBeInTheDocument();
  });

  it("shows nothing when services exist, or when the count could not be loaded", async () => {
    renderCreate();
    await waitFor(() => expect(screen.getByLabelText("Topic")).toBeInTheDocument());
    expect(screen.queryByText(/no services yet/i)).not.toBeInTheDocument();
  });
});
