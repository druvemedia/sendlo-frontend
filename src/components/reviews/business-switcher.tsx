"use client";

import Link from "next/link";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BusinessResponse } from "@/types/review";

/** Business picker for the `/reviews` workspace header (mirrors `AccountSwitcher`). */
export function BusinessSwitcher({
  businesses,
  selectedId,
  hrefForBusiness,
}: {
  businesses: BusinessResponse[];
  selectedId: string;
  hrefForBusiness: (id: string) => string;
}) {
  const selected = businesses.find((b) => b.id === selectedId) ?? businesses[0];

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="sm" className="max-w-[240px] gap-1.5 px-1.5 text-[16.5px] font-semibold" />
        }
      >
        <span className="truncate">{selected?.name ?? "Select a business"}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Your businesses
        </p>
        <ul role="listbox" aria-label="Your businesses" className="max-h-64 overflow-y-auto">
          {businesses.map((b) => (
            <li key={b.id} role="option" aria-selected={b.id === selectedId}>
              <Link
                href={hrefForBusiness(b.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-secondary",
                  b.id === selectedId && "font-medium",
                )}
              >
                <span className="min-w-0 truncate">
                  {b.name}
                  {!b.is_active && <span className="ml-1.5 text-[11px] text-muted-foreground">(inactive)</span>}
                </span>
                {b.id === selectedId && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-border pt-1">
          <Link
            href="/reviews/businesses/new"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-primary hover:bg-secondary"
          >
            <Plus className="size-4" aria-hidden="true" /> New business
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
