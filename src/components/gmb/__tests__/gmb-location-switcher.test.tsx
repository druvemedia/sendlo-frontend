import { afterEach, describe, expect, it, vi } from "vitest";
// The real Base UI popover can't open in jsdom (it needs layout); Playwright covers the real one.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GmbLocationSwitcher } from "@/components/gmb/location-switcher";
import { makeExpiredLocation, makeLocation } from "@/test/gmb-test-utils";
import type { GmbLocation } from "@/types/gmb";

const loc = (id: string, over: Partial<GmbLocation> = {}) =>
  makeLocation({ id, display_name: `Skyra — ${id}`, address: `${id} Sector Road, Navi Mumbai`, enabled: true, ...over });

const trigger = () => screen.getByRole("button", { name: /switch location\. current location/i });
const rows = () => within(screen.getByRole("list", { name: "Locations" })).getAllByRole("button");

afterEach(() => vi.restoreAllMocks());

describe("GmbLocationSwitcher — one location", () => {
  it("shows a subtle identity (name + address) and nothing to click", () => {
    render(<GmbLocationSwitcher locations={[loc("Vashi")]} activeId="Vashi" onSelect={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Active location: Skyra — Vashi" })).toBeInTheDocument();
    expect(screen.getByText("Skyra — Vashi")).toBeInTheDocument();
    expect(screen.getByText("Vashi Sector Road, Navi Mumbai")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/switch location/i)).not.toBeInTheDocument();
  });

  it("renders nothing for an active id that isn't in the list (never falls back to an index)", () => {
    const { container } = render(<GmbLocationSwitcher locations={[loc("a"), loc("b")]} activeId="zzz" onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("GmbLocationSwitcher — two locations", () => {
  const two = [loc("Vashi"), loc("Nerul")];

  it("a compact trigger names the current location; the popover lists both, with the active one checked", async () => {
    render(<GmbLocationSwitcher locations={two} activeId="Vashi" onSelect={vi.fn()} />);
    expect(trigger()).toHaveTextContent("Skyra — Vashi");
    expect(screen.queryByText("Switch location")).not.toBeInTheDocument();

    await userEvent.click(trigger());
    expect(await screen.findByText("Switch location")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search locations" })).toBeInTheDocument();
    const list = rows();
    expect(list).toHaveLength(2);
    expect(list[0]).toHaveAttribute("aria-current", "true");
    expect(within(list[0]).getByText("Current location")).toBeInTheDocument();
    expect(list[1]).not.toHaveAttribute("aria-current");
    expect(list[1]).toHaveTextContent("Nerul Sector Road, Navi Mumbai");
  });

  it("choosing another location reports its id and closes the popover; choosing the active one only closes it", async () => {
    const onSelect = vi.fn();
    render(<GmbLocationSwitcher locations={two} activeId="Vashi" onSelect={onSelect} />);

    await userEvent.click(trigger());
    await userEvent.click(rows()[0]);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.queryByRole("list", { name: "Locations" })).not.toBeInTheDocument();

    await userEvent.click(trigger());
    await userEvent.click(rows()[1]);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("Nerul");
    expect(screen.queryByRole("list", { name: "Locations" })).not.toBeInTheDocument();
  });

  it("marks locations that are not enabled or whose profile expired — and still lists them", async () => {
    const list = [loc("a"), loc("b", { enabled: false }), makeExpiredLocation({ id: "c", enabled: true })];
    render(<GmbLocationSwitcher locations={list} activeId="a" onSelect={vi.fn()} />);
    await userEvent.click(trigger());
    const r = rows();
    expect(r).toHaveLength(3);
    expect(within(r[0]).queryByText(/not enabled|profile expired/i)).not.toBeInTheDocument();
    expect(within(r[1]).getByText("Not enabled")).toBeInTheDocument();
    expect(within(r[2]).getByText("Profile expired")).toBeInTheDocument();
    expect(within(r[2]).getByText("Location profile expired")).toBeInTheDocument(); // placeholder name, never blank
  });
});

describe("GmbLocationSwitcher — many locations", () => {
  const many = Array.from({ length: 60 }, (_, i) => loc(`id-${i}`, { display_name: `Branch ${i}`, address: `${i} Ring Rd, ${i % 2 ? "Thane" : "Pune"}` }));

  it("lists every location once, in a scrollable list", async () => {
    render(<GmbLocationSwitcher locations={many} activeId="id-30" onSelect={vi.fn()} />);
    await userEvent.click(trigger());
    const r = rows();
    expect(r).toHaveLength(60);
    expect(new Set(r.map((b) => b.textContent)).size).toBe(60); // no duplicated rows
    expect(screen.getByRole("list", { name: "Locations" }).className).toMatch(/overflow-y-auto/);
    expect(r.filter((b) => b.getAttribute("aria-current") === "true")).toHaveLength(1);
    expect(r[30]).toHaveAttribute("aria-current", "true");
  });

  it("search filters by name and by address, entirely client-side", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<GmbLocationSwitcher locations={many} activeId="id-0" onSelect={vi.fn()} />);
    await userEvent.click(trigger());
    const search = screen.getByRole("searchbox", { name: "Search locations" });

    await userEvent.type(search, "branch 4");
    expect(rows().map((b) => b.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining("Branch 4"), expect.stringContaining("Branch 41")]),
    );
    // every term must match somewhere in the row (name or address), in any order
    expect(rows().every((b) => /branch/i.test(b.textContent ?? "") && /4/.test(b.textContent ?? ""))).toBe(true);
    expect(rows().some((b) => b.textContent?.includes("Branch 5 "))).toBe(false);

    await userEvent.clear(search);
    await userEvent.type(search, "thane");
    expect(rows()).toHaveLength(30);
    expect(rows().every((b) => /thane/i.test(b.textContent ?? ""))).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent("30 locations");
    expect(fetchSpy).not.toHaveBeenCalled(); // no discovery call for a search
  });

  it("a search with no match says so; the search is cleared when the popover is reopened", async () => {
    render(<GmbLocationSwitcher locations={many} activeId="id-0" onSelect={vi.fn()} />);
    await userEvent.click(trigger());
    await userEvent.type(screen.getByRole("searchbox", { name: "Search locations" }), "zzzzz");
    expect(screen.getByText("No locations match your search.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Locations" })).not.toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    await userEvent.click(trigger());
    expect(screen.getByRole("searchbox", { name: "Search locations" })).toHaveValue("");
    expect(rows()).toHaveLength(60);
  });

  it("picking a row from a filtered list reports THAT row's id (never a position in the filtered or full list)", async () => {
    const onSelect = vi.fn();
    render(<GmbLocationSwitcher locations={many} activeId="id-0" onSelect={onSelect} />);
    await userEvent.click(trigger());
    await userEvent.type(screen.getByRole("searchbox", { name: "Search locations" }), "Branch 47");
    const [only] = rows();
    expect(rows()).toHaveLength(1);
    await userEvent.click(only);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("id-47");
  });
});
