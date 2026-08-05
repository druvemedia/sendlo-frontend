"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateMessageTemplate } from "@/hooks/automation/useCreateMessageTemplate";
import { useUpdateMessageTemplate } from "@/hooks/automation/useUpdateMessageTemplate";
import { MESSAGE_TEMPLATE_VARIABLES, type MessageTemplate, type MessageTemplateType } from "@/types/message-template";

const TYPE_OPTIONS: { value: MessageTemplateType; label: string }[] = [
  { value: "GENERIC", label: "Generic" },
  { value: "DM", label: "DM" },
  { value: "PUBLIC_REPLY", label: "Public reply" },
];

// Mirrors the backend's allowlist client-side for instant feedback — the
// backend rejects any other {{token}} in content with a 422 naming it
// specifically (guide §6).
function findUnknownVariables(content: string): string[] {
  const found = content.match(/\{\{[^}]*\}\}/g) ?? [];
  const allowed = new Set<string>(MESSAGE_TEMPLATE_VARIABLES);
  return [...new Set(found.filter((token) => !allowed.has(token)))];
}

export function TemplateFormDialog({
  open,
  onOpenChange,
  template,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template?: MessageTemplate;
}) {
  const isEdit = !!template;
  const create = useCreateMessageTemplate();
  const update = useUpdateMessageTemplate(template?.id ?? "");
  const pending = create.isPending || update.isPending;

  const [name, setName] = useState("");
  const [type, setType] = useState<MessageTemplateType>("GENERIC");
  const [content, setContent] = useState("");
  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setName(template?.name ?? "");
      setType(template?.type ?? "GENERIC");
      setContent(template?.content ?? "");
    }
  }, [open, template]);

  const unknownVariables = findUnknownVariables(content);
  const canSubmit = name.trim().length > 0 && content.trim().length > 0 && unknownVariables.length === 0;

  function insertVariable(token: string) {
    const el = contentRef.current;
    if (!el) {
      setContent((c) => c + token);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    setContent(content.slice(0, start) + token + content.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + token.length;
    });
  }

  function handleSubmit() {
    if (!canSubmit) return;
    const payload = { name: name.trim(), type, content };
    if (isEdit) {
      update.mutate(payload, { onSuccess: () => onOpenChange(false) });
    } else {
      create.mutate(payload, { onSuccess: () => onOpenChange(false) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit template" : "Create template"}</DialogTitle>
          <DialogDescription>
            A reusable message you can copy into any automation or DM by hand.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tpl-name">Name</Label>
            <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={255} placeholder="e.g. Free ebook delivery" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as MessageTemplateType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tpl-content">Content</Label>
            <Textarea
              id="tpl-content"
              ref={contentRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
              maxLength={4000}
              placeholder="Hey {{username}} 👋 here's what you asked for: {{link}}"
            />
            <div className="flex flex-wrap gap-1.5">
              {MESSAGE_TEMPLATE_VARIABLES.map((variable) => (
                <Button key={variable} type="button" variant="outline" size="sm" onClick={() => insertVariable(variable)}>
                  {variable}
                </Button>
              ))}
            </div>
            <div className="flex items-center justify-between">
              {unknownVariables.length > 0 ? (
                <p className="text-xs text-destructive">
                  Unknown placeholder{unknownVariables.length > 1 ? "s" : ""}: {unknownVariables.join(", ")}
                </p>
              ) : (
                <span />
              )}
              <p className="text-right text-xs text-muted-foreground">{content.length} / 4000</p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={handleSubmit} disabled={!canSubmit || pending}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            {isEdit ? "Save changes" : "Create template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
