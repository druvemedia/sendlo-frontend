"use client";

import { useRef } from "react";
import { FileText, Smile } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMessageTemplates } from "@/hooks/automation/useMessageTemplates";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

// {{username}} {{comment}} {{keyword}} {{link}} {{creator_name}} are the only
// placeholders the message-template renderer substitutes at send time —
// {{creator_name}} was added in INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §6.
// Rendering is server-side only; this textarea shows the raw template.
const VARIABLES = ["{{username}}", "{{comment}}", "{{keyword}}", "{{link}}", "{{creator_name}}"];
const EMOJIS = ["👋", "🔥", "🎉", "✨", "💙", "🙌", "😍", "👇", "📚", "🛍️", "💸", "✅"];

export function StepMessage({ data, update }: WizardStepProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Message Templates (a standalone library, separate top-level page) had no
  // way to reach the one place its text is actually used — a creator drafting
  // there had to retype it here from memory (FOUNDER_REVIEW.md, "no
  // template-to-wizard bridge" finding). PUBLIC_REPLY-type templates are
  // excluded — they're written for the workflow engine's public-reply step,
  // not a DM.
  const { data: templates } = useMessageTemplates();
  const dmTemplates = templates?.filter((t) => t.type !== "PUBLIC_REPLY");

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
          {dmTemplates && dmTemplates.length > 0 && (
            <Popover>
              <PopoverTrigger render={<Button type="button" variant="outline" size="sm" />}>
                <FileText className="size-3.5" />
                Use a template
              </PopoverTrigger>
              <PopoverContent className="w-64 p-1">
                <div className="flex flex-col">
                  {dmTemplates.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => update({ message_template: template.content })}
                      className="flex flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left hover:bg-accent"
                    >
                      <span className="text-sm font-medium">{template.name}</span>
                      <span className="line-clamp-1 text-xs text-muted-foreground">{template.content}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}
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
