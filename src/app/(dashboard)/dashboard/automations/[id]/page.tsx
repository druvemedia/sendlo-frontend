"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, FlaskConical, Layers, Link2, Loader2, Pause, Pencil, Play, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAutomation } from "@/hooks/automation/useAutomation";
import { useUpdateAutomation } from "@/hooks/automation/useUpdateAutomation";
import { useDeleteAutomation } from "@/hooks/automation/useDeleteAutomation";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { MATCH_TYPES, MATCH_TYPE_LABELS } from "@/constants/matchTypes";
import { formatDate } from "@/lib/format";
import type { AutomationUpdateInput } from "@/types/automation";

export default function AutomationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);

  const { data: automation, isLoading } = useAutomation(id);
  const { data: accounts } = useInstagramAccounts();
  const updateAutomation = useUpdateAutomation(id);
  const remove = useDeleteAutomation();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    );
  }

  if (!automation) {
    return <p className="text-sm text-muted-foreground">Automation not found.</p>;
  }

  const username = accounts?.find((a) => a.id === automation.instagram_account_id)?.username;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={automation.keyword}
        description={`${username ? `@${username}` : "Instagram account"} · Created ${formatDate(automation.created_at)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" />
              Edit
            </Button>
            <Button
              variant="outline"
              onClick={() => updateAutomation.mutate({ enabled: !automation.enabled })}
              disabled={updateAutomation.isPending}
            >
              {automation.enabled ? <Pause className="size-4" /> : <Play className="size-4" />}
              {automation.enabled ? "Pause" : "Activate"}
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await remove.mutateAsync(automation.id);
                router.push("/dashboard/automations");
              }}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={automation.enabled ? "active" : "paused"} />
        <Badge variant="outline">{MATCH_TYPE_LABELS[automation.match_type]}</Badge>
        {automation.dry_run && <Badge variant="outline">Dry run</Badge>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-accent">
              <Layers className="size-4 text-accent-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Priority</p>
              <p className="font-heading text-xl font-semibold">{automation.priority}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-accent">
              <Clock className="size-4 text-accent-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Cooldown</p>
              <p className="font-heading text-xl font-semibold">{automation.cooldown_seconds}s</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-accent">
              <FlaskConical className="size-4 text-accent-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Max triggers</p>
              <p className="font-heading text-xl font-semibold">{automation.max_triggers_per_user ?? "∞"}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Message preview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="max-w-sm rounded-2xl rounded-tl-sm bg-muted px-4 py-3 text-sm whitespace-pre-wrap">
            {automation.message_template}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Link</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
            <Link2 className="size-4 shrink-0" />
            {automation.link || "No link set"}
          </p>
        </CardContent>
      </Card>

      <EditAutomationDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        automation={automation}
        onSave={(payload) => updateAutomation.mutateAsync(payload)}
      />
    </div>
  );
}

function EditAutomationDialog({
  open,
  onOpenChange,
  automation,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  automation: NonNullable<ReturnType<typeof useAutomation>["data"]>;
  onSave: (payload: AutomationUpdateInput) => Promise<unknown>;
}) {
  const [form, setForm] = useState<AutomationUpdateInput>({
    keyword: automation.keyword,
    match_type: automation.match_type,
    message_template: automation.message_template,
    link: automation.link,
    priority: automation.priority,
    cooldown_seconds: automation.cooldown_seconds,
    max_triggers_per_user: automation.max_triggers_per_user,
    dry_run: automation.dry_run,
  });
  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    setIsSaving(true);
    try {
      await onSave(form);
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit automation</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-keyword">Keyword</Label>
            <Input
              id="edit-keyword"
              value={form.keyword}
              onChange={(e) => setForm((f) => ({ ...f, keyword: e.target.value }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-match-type">Match type</Label>
            <Select
              value={form.match_type}
              onValueChange={(v) => setForm((f) => ({ ...f, match_type: v as AutomationUpdateInput["match_type"] }))}
            >
              <SelectTrigger id="edit-match-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MATCH_TYPES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-message">Message</Label>
            <Textarea
              id="edit-message"
              rows={4}
              maxLength={4000}
              value={form.message_template}
              onChange={(e) => setForm((f) => ({ ...f, message_template: e.target.value }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-link">Link</Label>
            <Input
              id="edit-link"
              value={form.link ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, link: e.target.value || null }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-priority">Priority</Label>
              <Input
                id="edit-priority"
                type="number"
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: Number(e.target.value) }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-cooldown">Cooldown (s)</Label>
              <Input
                id="edit-cooldown"
                type="number"
                min={0}
                value={form.cooldown_seconds}
                onChange={(e) => setForm((f) => ({ ...f, cooldown_seconds: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-max-triggers">Max triggers per commenter</Label>
            <Input
              id="edit-max-triggers"
              type="number"
              min={1}
              placeholder="Unlimited"
              value={form.max_triggers_per_user ?? ""}
              onChange={(e) =>
                setForm((f) => ({ ...f, max_triggers_per_user: e.target.value ? Number(e.target.value) : null }))
              }
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <p className="text-sm font-medium">Dry run</p>
            <Switch
              checked={form.dry_run}
              onCheckedChange={(checked) => setForm((f) => ({ ...f, dry_run: checked }))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
