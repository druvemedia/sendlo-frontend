"use client";

import { Check, ChevronDown, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { InstagramGlyph } from "@/components/shared/instagram-glyph";
import { InstagramAccount } from "@/types/instagram";

interface AccountSwitcherProps {
  accounts: InstagramAccount[];
  selected?: InstagramAccount;
  onSelect: (accountId: string) => void;
  onConnectAnother: () => void;
  connectPending?: boolean;
}

function AccountAvatar({ account }: { account: InstagramAccount }) {
  return account.profile_picture_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={account.profile_picture_url} alt="" className="size-7 shrink-0 rounded-full object-cover" />
  ) : (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-full text-white"
      style={{ background: "linear-gradient(155deg,#F58529,#DD2A7B,#8134AF)" }}
    >
      <InstagramGlyph className="size-3.5" />
    </span>
  );
}

/** Lets a creator switch between multiple connected Instagram accounts (a real, plan-limited
 * capability — see `PlanLimits.accounts`) and connect an additional one, all from one place. */
export function AccountSwitcher({ accounts, selected, onSelect, onConnectAnother, connectPending }: AccountSwitcherProps) {
  return (
    <Popover>
      <PopoverTrigger className="-mx-1 flex min-w-0 items-center gap-1 rounded-md px-1 hover:bg-secondary/70">
        <span className="truncate">{selected?.username ? `@${selected.username}` : "Instagram"}</span>
        {accounts.length > 0 && <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5">
        {accounts.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onSelect(a.id)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-secondary"
          >
            <AccountAvatar account={a} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">@{a.username}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {a.followers_count != null ? `${a.followers_count.toLocaleString()} followers` : (a.account_type ?? "Connected")}
              </p>
            </div>
            {selected?.id === a.id && <Check className="size-4 shrink-0 text-primary" strokeWidth={2.5} />}
          </button>
        ))}
        {accounts.length > 0 && <div className="my-1 border-t border-border" />}
        <button
          type="button"
          onClick={onConnectAnother}
          disabled={connectPending}
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] font-medium text-primary hover:bg-secondary disabled:opacity-60"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-primary/40">
            <Plus className="size-3.5" />
          </span>
          {connectPending ? "Connecting…" : "Connect another account"}
        </button>
      </PopoverContent>
    </Popover>
  );
}
