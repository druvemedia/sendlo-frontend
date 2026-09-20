"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { filterLocations, locationStatusNote } from "@/lib/gmbActiveLocation";
import { locationTitle } from "@/lib/gmbLocation";
import { cn } from "@/lib/utils";
import type { GmbLocation } from "@/types/gmb";

/** Name over address — what tells two branches apart. The address is Google's own string, shown as-is. */
function LocationIdentity({ location, className }: { location: GmbLocation; className?: string }) {
  return (
    <span className={cn("flex min-w-0 flex-col items-start text-left leading-tight", className)}>
      <span className="max-w-full truncate text-[16.5px] font-semibold tracking-tight">{locationTitle(location)}</span>
      {location.address && (
        <span className="max-w-full truncate text-[11.5px] font-normal text-muted-foreground">{location.address}</span>
      )}
    </span>
  );
}

/**
 * The header's location control. One location → a plain identity (nothing to choose, so nothing to click).
 * Two or more → a compact trigger opening a searchable list of every discovered location, including ones
 * that aren't enabled or whose profile expired (marked, not hidden — the Locations tab manages them).
 * Rows are keyed and selected by `location.id`; the parent decides what selecting means.
 */
export function GmbLocationSwitcher({
  locations,
  activeId,
  onSelect,
}: {
  locations: GmbLocation[];
  activeId: string;
  onSelect: (locationId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const active = locations.find((l) => l.id === activeId);
  if (!active) return null;

  if (locations.length < 2) {
    return (
      <span aria-label={`Active location: ${locationTitle(active)}`} role="group" className="flex min-w-0 px-1.5">
        <LocationIdentity location={active} />
      </span>
    );
  }

  const shown = filterLocations(locations, search);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Switch location. Current location: ${locationTitle(active)}`}
            className="h-auto min-h-9 max-w-full min-w-0 justify-between gap-2 px-1.5 py-1"
          />
        }
      >
        <LocationIdentity location={active} />
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(24rem,calc(100vw-2rem))] gap-2 p-2">
        <PopoverTitle className="px-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Switch location
        </PopoverTitle>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search locations"
            aria-label="Search locations"
            autoComplete="off"
            className="pl-8"
          />
        </div>
        <p role="status" className="sr-only">
          {shown.length} {shown.length === 1 ? "location" : "locations"}
        </p>
        {shown.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">No locations match your search.</p>
        ) : (
          <ul aria-label="Locations" className="max-h-[min(18rem,50vh)] overflow-y-auto">
            {shown.map((l) => {
              const isActive = l.id === activeId;
              const note = locationStatusNote(l);
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => {
                      setOpen(false);
                      setSearch("");
                      if (!isActive) onSelect(l.id);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none",
                      isActive && "bg-secondary/60",
                    )}
                  >
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className={cn("truncate text-sm", isActive && "font-medium")}>{locationTitle(l)}</span>
                      <span className="mt-0.5 truncate text-xs text-muted-foreground">
                        {l.address ?? "No address on file"}
                      </span>
                    </span>
                    {note && (
                      <Badge variant="outline" className="shrink-0 text-[10px] text-muted-foreground">
                        {note}
                      </Badge>
                    )}
                    {isActive && (
                      <>
                        <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="sr-only">Current location</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
