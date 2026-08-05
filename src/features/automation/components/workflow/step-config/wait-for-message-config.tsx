"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BuilderOptions, InteractionType, WaitForMessageStepConfig } from "@/types/workflow";

const INTERACTION_LABEL: Record<InteractionType, string> = {
  MESSAGE: "A DM reply",
  POSTBACK: "A button tap",
};

export function WaitForMessageConfig({
  config,
  onChange,
  builderOptions,
  fieldError,
}: {
  config: WaitForMessageStepConfig;
  onChange: (config: WaitForMessageStepConfig) => void;
  builderOptions: BuilderOptions | undefined;
  fieldError: (field: string) => string | undefined;
}) {
  const interactionTypes = config.interaction_types ?? ["MESSAGE"];
  const options: InteractionType[] = builderOptions?.interaction_types ?? ["MESSAGE", "POSTBACK"];

  function toggle(type: InteractionType, checked: boolean) {
    const next = checked ? [...interactionTypes, type] : interactionTypes.filter((t) => t !== type);
    onChange({ ...config, interaction_types: next });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Pauses the workflow until the fan replies or taps a button — or the timeout below passes.
      </p>
      <div className="flex flex-col gap-2">
        <Label>Resume on</Label>
        {options.map((type) => (
          <label key={type} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={interactionTypes.includes(type)}
              onCheckedChange={(checked) => toggle(type, checked === true)}
            />
            {INTERACTION_LABEL[type]}
          </label>
        ))}
        {fieldError("interaction_types") && (
          <p className="text-xs text-destructive">{fieldError("interaction_types")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Timeout (hours)</Label>
        <Input
          type="number"
          min={1}
          value={config.timeout_hours ?? 24}
          onChange={(e) => onChange({ ...config, timeout_hours: Number(e.target.value) || 24 })}
          className="w-32"
          aria-invalid={!!fieldError("timeout_hours")}
        />
        {fieldError("timeout_hours") && <p className="text-xs text-destructive">{fieldError("timeout_hours")}</p>}
      </div>
    </div>
  );
}
