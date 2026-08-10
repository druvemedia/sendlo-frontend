"use client";

import Link from "next/link";
import { useMessageTemplates } from "@/hooks/message-templates/useMessageTemplates";
import { MessageTemplateType } from "@/types/message-template";

interface TemplatePickerProps {
  allowedTypes: MessageTemplateType[];
  value: string | null;
  onChange: (id: string | null) => void;
}

/** A saved-template selector for a workflow step's `config.template_id` — the alternative to typing
 * `config.message_template` inline. GENERIC templates fit any step type. */
export function TemplatePicker({ allowedTypes, value, onChange }: TemplatePickerProps) {
  const { data: templates, isLoading } = useMessageTemplates();
  const options = (templates ?? []).filter((t) => allowedTypes.includes(t.type));

  if (!isLoading && options.length === 0) {
    return (
      <p className="text-[12.5px] text-muted-foreground">
        No templates yet —{" "}
        <Link href="/instagram?section=templates" className="font-medium text-primary underline underline-offset-2">
          create one
        </Link>{" "}
        first.
      </p>
    );
  }

  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      disabled={isLoading}
      aria-label="Choose a saved template"
      className="h-10 w-full rounded-xl border border-input bg-transparent px-3 text-[13.5px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <option value="">{isLoading ? "Loading templates…" : "Choose a template…"}</option>
      {options.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );
}
