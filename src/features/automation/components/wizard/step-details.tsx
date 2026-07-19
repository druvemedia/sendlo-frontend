"use client";

import { FlaskConical } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

export function StepDetails({ data, update }: WizardStepProps) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Link &amp; limits</h2>
        <p className="text-sm text-muted-foreground">Fine-tune the link and how often this rule can fire.</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="link">Link (optional)</Label>
        <Input
          id="link"
          placeholder="https://yourpage.com/offer"
          value={data.link ?? ""}
          onChange={(e) => update({ link: e.target.value || null })}
        />
        <p className="text-xs text-muted-foreground">Available in the message as the {"{{link}}"} placeholder.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="priority">Priority</Label>
          <Input
            id="priority"
            type="number"
            value={data.priority ?? 0}
            onChange={(e) => update({ priority: Number(e.target.value) })}
          />
          <p className="text-xs text-muted-foreground">Higher runs first if multiple rules match the same comment.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cooldown">Cooldown (seconds)</Label>
          <Input
            id="cooldown"
            type="number"
            min={0}
            value={data.cooldown_seconds ?? 0}
            onChange={(e) => update({ cooldown_seconds: Number(e.target.value) })}
          />
          <p className="text-xs text-muted-foreground">0 = no cooldown between DMs to the same commenter.</p>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="maxTriggers">Max triggers per commenter (optional)</Label>
        <Input
          id="maxTriggers"
          type="number"
          min={1}
          placeholder="Unlimited"
          value={data.max_triggers_per_user ?? ""}
          onChange={(e) => update({ max_triggers_per_user: e.target.value ? Number(e.target.value) : null })}
        />
        <p className="text-xs text-muted-foreground">Lifetime cap per commenter — leave blank for unlimited.</p>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border p-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-accent">
            <FlaskConical className="size-4 text-accent-foreground" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-sm font-medium">Dry run</p>
            <p className="text-xs text-muted-foreground">Log matches but never actually send a DM — good for testing.</p>
          </div>
        </div>
        <Switch checked={data.dry_run ?? false} onCheckedChange={(checked) => update({ dry_run: checked })} />
      </div>
    </div>
  );
}
