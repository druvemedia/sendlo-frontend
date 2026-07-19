"use client";

import { Check } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { cn } from "@/lib/utils";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

export function StepAccount({ data, update }: WizardStepProps) {
  const { data: accounts, isLoading } = useInstagramAccounts();
  const connectedAccounts = accounts?.filter((a) => a.connected);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-heading text-lg font-semibold">Choose an Instagram account</h2>
        <p className="text-sm text-muted-foreground">Pick which connected account this automation runs on.</p>
      </div>

      <div className="flex flex-col gap-2">
        {isLoading && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}

        {!isLoading && connectedAccounts?.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            No connected Instagram accounts yet. Connect one from Instagram Accounts first.
          </p>
        )}

        {connectedAccounts?.map((account) => {
          const selected = data.instagram_account_id === account.id;
          return (
            <button
              key={account.id}
              type="button"
              onClick={() => update({ instagram_account_id: account.id })}
              className={cn(
                "flex items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:bg-accent/40",
                selected && "border-primary bg-primary/5 ring-1 ring-primary"
              )}
            >
              <Avatar className="size-10">
                <AvatarFallback>{(account.username ?? "IG")[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <p className="text-sm font-medium">{account.username ? `@${account.username}` : "Unnamed account"}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {account.account_type?.toLowerCase().replace("_", " ") ?? "Instagram account"}
                </p>
              </div>
              {selected && (
                <div className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
