"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ComboboxProps<T> {
  items: T[];
  /** The currently selected item's key, or `null`/`undefined` for "nothing selected." */
  value: string | null | undefined;
  onChange: (value: string) => void;
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** Accessible name for the trigger button AND the option listbox. */
  ariaLabel: string;
  disabled?: boolean;
  /** Custom trigger content (e.g. to show more than just the label) — falls back to the selected item's
   * label, or `placeholder` when nothing is selected. */
  renderTrigger?: (selected: T | undefined) => React.ReactNode;
  className?: string;
  id?: string;
}

/**
 * A generic single-select searchable dropdown, built on the SAME architecture
 * `location-switcher.tsx` already established in this codebase (a `Popover` + a plain search `Input` +
 * a filtered list) — generalised here, with real arrow-key roving navigation added (the switcher's own
 * list relies on Tab, which is fine for a handful of locations but impractical for a list of hundreds,
 * e.g. IANA timezones). Deliberately NOT built on `cmdk` (present in package.json but unused anywhere in
 * this app) — using it here would introduce a second, competing searchable-list mechanism alongside the
 * one this codebase already has, rather than reusing and generalising the existing one.
 *
 * Generic over `T` so any later 10H-3/10H-4 dropdown (not just the timezone selector) can reuse it
 * without a rewrite — but its OWN scope stays selection/search behaviour only, nothing domain-specific.
 */
export function Combobox<T>({
  items,
  value,
  onChange,
  getKey,
  getLabel,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyMessage = "No results.",
  ariaLabel,
  disabled,
  renderTrigger,
  className,
  id,
}: ComboboxProps<T>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlight, setHighlight] = useState(0);
  const listId = useId();

  const selected = useMemo(() => items.find((i) => getKey(i) === value), [items, value, getKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => getLabel(i).toLowerCase().includes(q));
  }, [items, search, getLabel]);

  useEffect(() => {
    setHighlight(0);
  }, [search, open]);

  function commit(item: T) {
    onChange(getKey(item));
    setOpen(false);
    setSearch("");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = filtered[highlight];
      if (item) commit(item);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const highlightedItem = filtered[highlight];
  const activeOptionId = highlightedItem ? `${listId}-${getKey(highlightedItem)}` : undefined;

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
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn("w-full min-w-0 justify-between gap-2 font-normal", className)}
          />
        }
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {renderTrigger ? (
            renderTrigger(selected)
          ) : selected ? (
            getLabel(selected)
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] gap-2 p-2">
        <Input
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          aria-label={searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={searchPlaceholder}
          autoComplete="off"
        />
        <p role="status" className="sr-only">
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </p>
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">{emptyMessage}</p>
        ) : (
          <ul id={listId} role="listbox" aria-label={ariaLabel} className="max-h-[min(16rem,50vh)] overflow-y-auto">
            {filtered.map((item, i) => {
              const key = getKey(item);
              const isSelected = key === value;
              const isHighlighted = i === highlight;
              return (
                // A bare `<li>` carries an IMPLICIT `listitem` role, which is not a valid child of
                // `role="listbox"` (only `option` is) — `role="presentation"` strips that mismatched
                // semantic while keeping the element for list styling; the real ARIA role lives on the
                // `option` button below.
                <li key={key} role="presentation">
                  <button
                    type="button"
                    id={`${listId}-${key}`}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={-1}
                    onMouseEnter={() => setHighlight(i)}
                    onClick={() => commit(item)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none",
                      isHighlighted && "bg-secondary",
                      isSelected && "font-medium",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{getLabel(item)}</span>
                    {isSelected && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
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
