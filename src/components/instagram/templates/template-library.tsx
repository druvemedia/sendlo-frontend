"use client";

import { useState } from "react";
import { FileText, Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useMessageTemplates } from "@/hooks/message-templates/useMessageTemplates";
import { useDeleteMessageTemplate } from "@/hooks/message-templates/useDeleteMessageTemplate";
import { TemplateForm } from "./template-form";
import { MessageTemplate } from "@/types/message-template";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const TYPE_LABEL: Record<MessageTemplate["type"], string> = {
  GENERIC: "Generic",
  DM: "DM",
  PUBLIC_REPLY: "Public reply",
};

export function TemplateLibrary() {
  const { data: templates, isLoading } = useMessageTemplates();
  const deleteTemplate = useDeleteMessageTemplate();

  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  function handleDelete(t: MessageTemplate) {
    if (!window.confirm(`Delete the template "${t.name}"? This can't be undone from here.`)) return;
    deleteTemplate.mutate(t.id, {
      onSuccess: () => toast.success("Template deleted"),
      onError: (err) => toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't delete this template."),
    });
  }

  return (
    <div className="rounded-2xl border border-border bg-card/60 p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[17px] font-semibold tracking-tight">Message Templates</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            A reusable message library. Pick a saved template from any Send DM or Public Reply step in the
            workflow builder instead of typing the same message twice.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[10.5px] font-semibold text-primary">
          <FileText className="size-3" />
          {templates?.length ?? 0}
        </span>
      </div>

      <div className="mt-4 mb-3 flex justify-end">
        {!creating && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" />
            New template
          </Button>
        )}
      </div>

      {creating && (
        <div className="mb-3">
          <TemplateForm onSaved={() => setCreating(false)} onCancel={() => setCreating(false)} />
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-secondary" />
          ))}
        </div>
      ) : !templates?.length && !creating ? (
        <div className="rounded-xl bg-secondary/40 p-5 text-center">
          <p className="text-[13px] text-muted-foreground">No templates yet — create one to reuse it across your automations.</p>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl bg-secondary/20 px-4">
          {templates?.map((t) =>
            editingId === t.id ? (
              <div key={t.id} className="py-3">
                <TemplateForm template={t} onSaved={() => setEditingId(null)} onCancel={() => setEditingId(null)} />
              </div>
            ) : (
              <div key={t.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13px] font-semibold">{t.name}</p>
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {TYPE_LABEL[t.type]}
                    </Badge>
                  </div>
                  <p className="truncate text-[12px] text-muted-foreground">{t.content}</p>
                </div>
                <p className="hidden text-[11px] text-muted-foreground sm:block">
                  {t.variables.length > 0 ? `uses ${t.variables.join(", ")}` : ""}
                </p>
                <button
                  type="button"
                  onClick={() => setEditingId(t.id)}
                  aria-label={`Edit "${t.name}"`}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(t)}
                  disabled={deleteTemplate.isPending}
                  aria-label={`Delete "${t.name}"`}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
