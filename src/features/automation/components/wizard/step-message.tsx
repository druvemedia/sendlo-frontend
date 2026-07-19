"use client";

import { useRef } from "react";
import { Smile } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

// {{username}} {{comment}} {{keyword}} {{link}} are the only placeholders
// automation-service actually substitutes at send time — guide §02 §POST
// /automation. Rendering is server-side only; this textarea shows the raw
// template.
const VARIABLES = ["{{username}}", "{{comment}}", "{{keyword}}", "{{link}}"];
const EMOJIS = ["👋", "🔥", "🎉", "✨", "💙", "🙌", "😍", "👇", "📚", "🛍️", "💸", "✅"];

export function StepMessage({ data, update }: WizardStepProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function insertAtCursor(text: string) {
    const el = textareaRef.current;
    const current = data.message_template;
    if (!el) {
      update({ message_template: current + text });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = current.slice(0, start) + text + current.slice(end);
    update({ message_template: next });
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + text.length;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-heading text-lg font-semibold">Write your DM</h2>
        <p className="text-sm text-muted-foreground">
          Placeholders are substituted automatically when the message is sent.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Textarea
          ref={textareaRef}
          value={data.message_template}
          onChange={(e) => update({ message_template: e.target.value })}
          rows={5}
          maxLength={4000}
          placeholder="Hey {{username}} 👋 here's your link..."
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <Popover>
            <PopoverTrigger render={<Button type="button" variant="outline" size="sm" />}>
              <Smile className="size-3.5" />
              Emoji
            </PopoverTrigger>
            <PopoverContent className="w-56">
              <div className="grid grid-cols-6 gap-1">
                {EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => insertAtCursor(emoji)}
                    className="flex size-8 items-center justify-center rounded-md text-lg hover:bg-accent"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {VARIABLES.map((variable) => (
            <Button key={variable} type="button" variant="outline" size="sm" onClick={() => insertAtCursor(variable)}>
              {variable}
            </Button>
          ))}
        </div>
        <p className="text-right text-xs text-muted-foreground">{data.message_template.length} / 4000</p>
      </div>
    </div>
  );
}
