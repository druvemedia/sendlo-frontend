"use client";

import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import type { BuilderOptions, PublicReplyStepConfig } from "@/types/workflow";

export function PublicReplyConfig({
  config,
  onChange,
  builderOptions,
  fieldError,
}: {
  config: PublicReplyStepConfig;
  onChange: (config: PublicReplyStepConfig) => void;
  builderOptions: BuilderOptions | undefined;
  fieldError: (field: string) => string | undefined;
}) {
  const maxLength = builderOptions?.limits.max_public_reply_length ?? 2200;
  const variables = builderOptions?.supported_variables ?? ["username", "keyword", "comment", "link"];

  return (
    <div className="flex flex-col gap-1.5">
      <Label>Public reply</Label>
      <Textarea
        value={config.message_template}
        onChange={(e) => onChange({ message_template: e.target.value.slice(0, maxLength) })}
        rows={3}
        maxLength={maxLength}
        placeholder="Posted publicly under the comment — keep it short."
        aria-invalid={!!fieldError("message_template")}
      />
      <div className="flex flex-wrap gap-1.5">
        {variables.map((v) => (
          <Button
            key={v}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ message_template: `${config.message_template}{{${v}}}` })}
          >
            {`{{${v}}}`}
          </Button>
        ))}
      </div>
      <p className="text-right text-xs text-muted-foreground">{config.message_template.length} / {maxLength}</p>
      {fieldError("message_template") && <p className="text-xs text-destructive">{fieldError("message_template")}</p>}
    </div>
  );
}
