"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useDeleteMessageTemplate } from "@/hooks/automation/useDeleteMessageTemplate";
import { formatDate } from "@/lib/format";
import { TemplateFormDialog } from "@/features/templates/components/template-form-dialog";
import type { MessageTemplate } from "@/types/message-template";

const TYPE_LABEL: Record<MessageTemplate["type"], string> = {
  DM: "DM",
  PUBLIC_REPLY: "Public reply",
  GENERIC: "Generic",
};

export function TemplateCard({ template }: { template: MessageTemplate }) {
  const [editOpen, setEditOpen] = useState(false);
  const deleteTemplate = useDeleteMessageTemplate();

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-start justify-between">
            <h3 className="font-heading text-sm font-semibold">{template.name}</h3>
            <Badge variant="outline">{TYPE_LABEL[template.type]}</Badge>
          </div>
          <p className="line-clamp-3 text-sm text-muted-foreground">{template.content}</p>
          {template.variables.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {template.variables.map((v) => (
                <Badge key={v} variant="secondary" className="font-mono text-[10px]">
                  {v}
                </Badge>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground/70">Updated {formatDate(template.updated_at)}</p>
          <div className="flex gap-2 border-t border-border pt-3">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="size-3.5" />
              Edit
            </Button>
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>
                <Trash2 className="size-3.5" />
                Delete
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this template?</AlertDialogTitle>
                  <AlertDialogDescription>
                    &ldquo;{template.name}&rdquo; will be deleted. This can&apos;t be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => deleteTemplate.mutate(template.id)}
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      <TemplateFormDialog open={editOpen} onOpenChange={setEditOpen} template={template} />
    </>
  );
}
