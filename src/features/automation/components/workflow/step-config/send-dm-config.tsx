"use client";

import { Plus, Trash2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { BuilderOptions, SendDmStepConfig, WorkflowButton } from "@/types/workflow";

export function SendDmConfig({
  config,
  onChange,
  builderOptions,
  fieldError,
}: {
  config: SendDmStepConfig;
  onChange: (config: SendDmStepConfig) => void;
  builderOptions: BuilderOptions | undefined;
  fieldError: (field: string) => string | undefined;
}) {
  const buttons = config.buttons ?? [];
  const maxButtons = builderOptions?.limits.max_buttons ?? 3;
  const maxTitleLength = builderOptions?.limits.max_button_title_length ?? 20;
  const variables = builderOptions?.supported_variables ?? ["username", "keyword", "comment", "link"];

  function updateButton(index: number, patch: Partial<WorkflowButton>) {
    const next = buttons.map((b, i) => (i === index ? { ...b, ...patch } : b));
    onChange({ ...config, buttons: next });
  }

  function addButton() {
    if (buttons.length >= maxButtons) return;
    onChange({ ...config, buttons: [...buttons, { type: "web_url", title: "", url: "" }] });
  }

  function removeButton(index: number) {
    onChange({ ...config, buttons: buttons.filter((_, i) => i !== index) });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label>Message</Label>
        <Textarea
          value={config.message_template}
          onChange={(e) => onChange({ ...config, message_template: e.target.value })}
          rows={3}
          placeholder="Hey {{username}} 👋 here's what you asked for..."
          aria-invalid={!!fieldError("message_template")}
        />
        <div className="flex flex-wrap gap-1.5">
          {variables.map((v) => (
            <Button
              key={v}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange({ ...config, message_template: `${config.message_template}{{${v}}}` })}
            >
              {`{{${v}}}`}
            </Button>
          ))}
        </div>
        {fieldError("message_template") && <p className="text-xs text-destructive">{fieldError("message_template")}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Link (optional)</Label>
        <Input
          value={config.link ?? ""}
          onChange={(e) => onChange({ ...config, link: e.target.value || undefined })}
          placeholder="https://... — fills {{link}}"
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label>Buttons (optional, up to {maxButtons})</Label>
          {buttons.length < maxButtons && (
            <Button type="button" variant="outline" size="sm" onClick={addButton}>
              <Plus className="size-3.5" />
              Add button
            </Button>
          )}
        </div>
        {buttons.map((button, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <div className="flex items-center gap-2">
              <Select value={button.type} onValueChange={(v) => updateButton(i, { type: v as "web_url" | "postback" })}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="web_url">Link</SelectItem>
                  <SelectItem value="postback">Button tap</SelectItem>
                </SelectContent>
              </Select>
              <Input
                value={button.title}
                onChange={(e) => updateButton(i, { title: e.target.value.slice(0, maxTitleLength) })}
                placeholder="Button label"
                maxLength={maxTitleLength}
                className="flex-1"
              />
              <Button type="button" variant="ghost" size="icon-xs" onClick={() => removeButton(i)}>
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            {button.type === "web_url" ? (
              <Input
                value={button.url ?? ""}
                onChange={(e) => updateButton(i, { url: e.target.value })}
                placeholder="https://..."
              />
            ) : (
              <Input
                value={button.payload ?? ""}
                onChange={(e) => updateButton(i, { payload: e.target.value })}
                placeholder="Postback payload (returned when tapped)"
              />
            )}
          </div>
        ))}
        {fieldError("buttons") && <p className="text-xs text-destructive">{fieldError("buttons")}</p>}
      </div>
    </div>
  );
}
