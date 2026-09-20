"use client";

import Link from "next/link";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { GmbAccount } from "@/types/gmb";

export function accountLabel(account: GmbAccount): string {
  return account.email ?? "Google account";
}

/** Connected-Google-account picker for the `/gmb` workspace header (mirrors `BusinessSwitcher`). A Google
 * account is an identity that can manage several locations — it is not itself a business or a location. */
export function AccountSwitcher({
  accounts,
  selectedId,
  hrefForAccount,
  onConnect,
  connecting,
  compact = false,
}: {
  accounts: GmbAccount[];
  selectedId: string;
  hrefForAccount: (id: string) => string;
  onConnect: () => void;
  connecting: boolean;
  /** Small, muted trigger for use on the header's subtitle line (the location is the header's headline). */
  compact?: boolean;
}) {
  const selected = accounts.find((a) => a.id === selectedId) ?? accounts[0];

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "max-w-[260px] gap-1.5 px-1.5",
              compact ? "h-6 text-xs font-normal text-muted-foreground" : "text-[16.5px] font-semibold",
            )}
          />
        }
      >
        <span className="truncate">{selected ? accountLabel(selected) : "Select a Google account"}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Google accounts
        </p>
        <ul role="listbox" aria-label="Google accounts" className="max-h-64 overflow-y-auto">
          {accounts.map((a) => (
            <li key={a.id} role="option" aria-selected={a.id === selectedId}>
              <Link
                href={hrefForAccount(a.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-secondary",
                  a.id === selectedId && "font-medium",
                )}
              >
                <span className="min-w-0 truncate">
                  {accountLabel(a)}
                  {!a.connected && <span className="ml-1.5 text-[11px] text-muted-foreground">(disconnected)</span>}
                </span>
                {a.id === selectedId && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-border pt-1">
          <button
            type="button"
            disabled={connecting}
            onClick={onConnect}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-primary hover:bg-secondary disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden="true" /> {connecting ? "Starting…" : "Connect another account"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
