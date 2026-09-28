import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
// The real Base UI popover can't open in jsdom (it needs layout); Playwright covers the real one —
// same established workaround `gmb-location-switcher.test.tsx` already uses for the same reason.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GmbTimezoneSelect } from "@/components/gmb/timezone-select";
import * as gmbTimezone from "@/lib/gmbTimezone";

/** A tiny controlled wrapper so tests can assert on the value the component reports back, exactly the
 * way a real caller (a future schedule/series form) would hold it in its own state. */
function Controlled({ initial = null as string | null, showBrowserSuggestion = false }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <div>
      <p data-testid="value">{value ?? "(none)"}</p>
      <GmbTimezoneSelect value={value} onChange={setValue} ariaLabel="Business timezone" showBrowserSuggestion={showBrowserSuggestion} />
    </div>
  );
}

describe("GmbTimezoneSelect — selected value", () => {
  it("renders the selected IANA zone's label on the trigger", () => {
    render(<Controlled initial="America/New_York" />);
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent("America/New York");
  });

  it("null/undefined is safe — shows the placeholder, never crashes", () => {
    expect(() => render(<Controlled initial={null} />)).not.toThrow();
    expect(screen.getByRole("button", { name: /business timezone/i })).toHaveTextContent(/select a timezone/i);
  });
});

describe("GmbTimezoneSelect — search + selection", () => {
  it("search filters the option list, and selecting one updates the caller's value", async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
    const search = await screen.findByRole("combobox");
    await userEvent.type(search, "New York");

    await waitFor(() => {
      const options = screen.getAllByRole("option");
      expect(options).toHaveLength(1);
      expect(options[0]).toHaveTextContent("America/New York");
    });

    await userEvent.click(screen.getByRole("option", { name: /America\/New York/i }));
    expect(await screen.findByTestId("value")).toHaveTextContent("America/New_York");
  });

  it("a search with no matches shows the empty message, not an empty silent list", async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
    const search = await screen.findByRole("combobox");
    await userEvent.type(search, "Nowhereland");
    expect(await screen.findByText(/no matching timezone/i)).toBeInTheDocument();
  });
});

describe("GmbTimezoneSelect — keyboard", () => {
  it("ArrowDown then Enter selects the highlighted option without a mouse", async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
    const search = await screen.findByRole("combobox");
    await userEvent.type(search, "New York");
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));

    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(await screen.findByTestId("value")).toHaveTextContent("America/New_York");
  });

  it("Escape closes the list without changing the value", async () => {
    render(<Controlled initial="UTC" />);
    await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
    await screen.findByRole("combobox");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(screen.getByTestId("value")).toHaveTextContent("UTC");
  });
});

describe("GmbTimezoneSelect — no frontend DST/offset computation", () => {
  it("nothing rendered looks like a computed UTC offset (e.g. '+05:30') — only plain zone names appear", async () => {
    render(<Controlled />);
    await userEvent.click(screen.getByRole("button", { name: /business timezone/i }));
    await screen.findByRole("combobox");
    const listbox = screen.getByRole("listbox");
    expect(listbox.textContent).not.toMatch(/[+-]\d{2}:\d{2}/);
  });
});

describe("GmbTimezoneSelect — browser timezone suggestion", () => {
  it("off by default: no suggestion is shown even if the browser zone differs from the value", () => {
    vi.spyOn(gmbTimezone, "browserTimeZone").mockReturnValue("Europe/London");
    render(<Controlled initial="America/New_York" showBrowserSuggestion={false} />);
    expect(screen.queryByText(/your device reports/i)).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("when enabled and different from the current value, offers it as a suggestion — clicking it fills the field but only via that explicit click", async () => {
    vi.spyOn(gmbTimezone, "browserTimeZone").mockReturnValue("Europe/London");
    render(<Controlled initial="America/New_York" showBrowserSuggestion />);

    expect(screen.getByText(/your device reports/i)).toBeInTheDocument();
    // Never silently overwrote the stored value just by rendering.
    expect(screen.getByTestId("value")).toHaveTextContent("America/New_York");

    await userEvent.click(screen.getByRole("button", { name: /use this/i }));
    expect(await screen.findByTestId("value")).toHaveTextContent("Europe/London");
    vi.restoreAllMocks();
  });

  it("no suggestion shown once the value already matches the browser zone", () => {
    vi.spyOn(gmbTimezone, "browserTimeZone").mockReturnValue("America/New_York");
    render(<Controlled initial="America/New_York" showBrowserSuggestion />);
    expect(screen.queryByText(/your device reports/i)).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
