import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";
import { NOTIF_BASE } from "@/test/notification-test-utils";
import { SettingsNotificationsPanel } from "@/components/settings/settings-notifications-panel";
import type { NotificationPreferences, NotificationPreferencesUpdateInput } from "@/types/notification";

const URL = `${NOTIF_BASE}/notifications/preferences`;

type Save = (input: NotificationPreferencesUpdateInput) => Response | Promise<Response>;

/** An in-memory preferences endpoint that merges channels, as the backend does. */
function installPreferences(over: Partial<NotificationPreferences> = {}) {
  const state = {
    prefs: {
      marketing_opt_in: false,
      optional_channels: { email: true, push: true, in_app: true } as Record<string, boolean>,
      ...over,
    },
    saves: [] as NotificationPreferencesUpdateInput[],
    /** Replaces the normal answer to a save. */
    onSave: null as Save | null,
    store(input: NotificationPreferencesUpdateInput) {
      state.prefs = {
        marketing_opt_in: input.marketing_opt_in ?? state.prefs.marketing_opt_in,
        optional_channels: { ...state.prefs.optional_channels, ...input.optional_channels },
      };
    },
  };
  server.use(
    http.get(URL, () => HttpResponse.json(envelope(state.prefs))),
    http.patch(URL, async ({ request }) => {
      const input = (await request.json()) as NotificationPreferencesUpdateInput;
      state.saves.push(input);
      if (state.onSave) return state.onSave(input);
      state.store(input);
      return HttpResponse.json(envelope(state.prefs));
    }),
  );
  return state;
}

const email = () => screen.findByRole("switch", { name: "Email" });
const fail = (status: number, code?: string) =>
  HttpResponse.json(errorEnvelope("backend text", code ? [{ code, message: "backend text" }] : []), { status });

beforeEach(() => setAuthenticated());

describe("SettingsNotificationsPanel", () => {
  it("offers email, other in-app and marketing; no push; workflow failures are fixed on", async () => {
    installPreferences();
    renderWithClient(<SettingsNotificationsPanel />);
    await email();

    expect(screen.getAllByRole("switch").map((s) => s.getAttribute("aria-label"))).toEqual([
      "Email",
      "Other in-app notifications",
      "Marketing & product updates",
    ]);
    expect(screen.queryByText(/push/i)).toBeNull();
    expect(screen.getByText("Workflow failure alerts")).toBeInTheDocument();
    expect(screen.getByText("Always on")).toBeInTheDocument();
  });

  it("keeps workflow failure alerts on when other in-app notifications are off", async () => {
    installPreferences({ optional_channels: { email: false, push: false, in_app: false } });
    renderWithClient(<SettingsNotificationsPanel />);
    expect(await screen.findByRole("switch", { name: "Other in-app notifications" })).not.toBeChecked();
    expect(screen.getByText("Always on")).toBeInTheDocument();
  });

  it("sends only the changed channel, shows the save in progress, then that it is saved", async () => {
    const backend = installPreferences();
    backend.onSave = async (input) => {
      await delay(60);
      backend.store(input);
      return HttpResponse.json(envelope(backend.prefs));
    };
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);

    await user.click(await email());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saving…"));
    expect(await email()).not.toBeChecked();
    expect(await email()).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved"));
    expect(await email()).not.toBeChecked();
    expect(await email()).toHaveFocus();
    expect(backend.saves).toEqual([{ optional_channels: { email: false } }]);
    // The hidden push preference is left as it was.
    expect(backend.prefs.optional_channels).toEqual({ email: false, push: true, in_app: true });
  });

  it("saves marketing on its own", async () => {
    const backend = installPreferences();
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);
    await user.click(await screen.findByRole("switch", { name: "Marketing & product updates" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved"));
    expect(backend.saves).toEqual([{ marketing_opt_in: true }]);
  });

  it("sends one request for repeated clicks, on the same switch or another", async () => {
    const backend = installPreferences();
    backend.onSave = async (input) => {
      await delay(60);
      backend.store(input);
      return HttpResponse.json(envelope(backend.prefs));
    };
    renderWithClient(<SettingsNotificationsPanel />);
    const toggle = await email();
    // No render between these: `isPending` alone would let the second one through.
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("switch", { name: "Marketing & product updates" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved"));
    expect(backend.saves).toEqual([{ optional_channels: { email: false } }]);
  });

  it("after a failed save: goes back to the stored value, says so, and retries the same change", async () => {
    const backend = installPreferences();
    backend.onSave = () => fail(500);
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);

    await user.click(await email());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't save your change. Please try again.");
    expect(await email()).toBeChecked();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    backend.onSave = null;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(await email()).not.toBeChecked();
    expect(backend.saves).toEqual([{ optional_channels: { email: false } }, { optional_channels: { email: false } }]);
  });

  it("shows the change as saved when only the answer was lost", async () => {
    const backend = installPreferences();
    backend.onSave = (input) => {
      backend.store(input);
      return HttpResponse.error();
    };
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);
    await user.click(await email());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(await email()).not.toBeChecked();
  });

  it.each([
    ["does not carry the change", (p: NotificationPreferences) => p],
    ["is empty", () => null],
  ])("does not claim success when a 200 answer %s", async (_name, answer) => {
    const backend = installPreferences();
    backend.onSave = () => HttpResponse.json(envelope(answer(backend.prefs)));
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);
    await user.click(await email());
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't confirm your change was saved.");
    expect(await email()).toBeChecked();
  });

  it.each([
    [403, "ACCOUNT_RESTRICTED", "This account is being deleted, so preferences can't be changed."],
    [503, "TEMPORARILY_UNAVAILABLE", "We couldn't save your change. Please try again."],
  ])("explains a %i %s", async (status, code, message) => {
    const backend = installPreferences();
    backend.onSave = () => fail(status, code);
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);
    await user.click(await email());
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("shows a load failure with a retry", async () => {
    installPreferences();
    server.use(http.get(URL, () => fail(500), { once: true }));
    const user = userEvent.setup();
    renderWithClient(<SettingsNotificationsPanel />);
    await user.click(within(await screen.findByRole("alert")).getByRole("button", { name: "Try again" }));
    expect(await email()).toBeChecked();
  });
});
