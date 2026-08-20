"use client";

import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";

export interface ButtonValue {
  id: string;
  title: string;
  kind: "LINK" | "REPLY";
  url: string;
}

interface ButtonEditorProps {
  value: ButtonValue[];
  onChange: (value: ButtonValue[]) => void;
  max?: number;
  titleMaxLength?: number;
}

/** Buttons attach inline to whichever message they belong to (base or follow-up) — the technical
 * "payload" field Instagram needs for a reply-action button is auto-generated from its title at
 * submit time and never shown here; a business owner only ever picks "opens a link" or "waits for
 * a reply". */
export function ButtonEditor({ value, onChange, max = 3, titleMaxLength = 20 }: ButtonEditorProps) {
  function update(id: string, patch: Partial<ButtonValue>) {
    onChange(value.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }
  function remove(id: string) {
    onChange(value.filter((b) => b.id !== id));
  }
  function add() {
    onChange([...value, { id: crypto.randomUUID(), title: "", kind: "LINK", url: "" }]);
  }

  return (
    <div className="mt-3 space-y-2">
      {value.map((b) => (
        <div key={b.id} className="space-y-2 rounded-xl border border-border bg-secondary/60 p-2.5">
          <div className="flex items-center gap-2">
            <Input
              value={b.title}
              onChange={(e) => update(b.id, { title: e.target.value })}
              placeholder="Button text"
              maxLength={titleMaxLength}
              className="h-9 flex-1 bg-card"
              aria-label="Button text"
            />
            <select
              value={b.kind}
              onChange={(e) => update(b.id, { kind: e.target.value as ButtonValue["kind"] })}
              aria-label="Button action"
              className="h-9 rounded-lg border border-input bg-card px-2 text-[12.5px] outline-none"
            >
              <option value="LINK">Opens a link</option>
              <option value="REPLY">Waits for a reply</option>
            </select>
            <button
              type="button"
              onClick={() => remove(b.id)}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Remove button"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {b.kind === "LINK" && (
            <Input
              value={b.url}
              onChange={(e) => update(b.id, { url: e.target.value })}
              placeholder="https://"
              className="h-9 bg-card"
              aria-label="Button link"
            />
          )}
        </div>
      ))}

      {value.length < max && (
        <button
          type="button"
          onClick={add}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 text-[12px] font-medium text-muted-foreground hover:border-primary hover:text-primary"
        >
          <Plus className="size-3.5" />
          Add a button
        </button>
      )}
      <p className="text-[11px] text-muted-foreground">Up to {max} buttons, short labels work best</p>
    </div>
  );
}
