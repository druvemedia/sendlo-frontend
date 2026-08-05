"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, ExternalLink, FileQuestion, FlaskConical, Images, Layers, Link2, Loader2, Pause, Pencil, Play, Trash2, Workflow as WorkflowIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { ApiError } from "@/lib/api/envelope";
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
import { useAutomation } from "@/hooks/automation/useAutomation";
import { useUpdateAutomation } from "@/hooks/automation/useUpdateAutomation";
import { useDeleteAutomation } from "@/hooks/automation/useDeleteAutomation";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useMediaByPlatformId } from "@/hooks/instagram/useMediaDetail";
import { MATCH_TYPES, MATCH_TYPE_LABELS, isValidRegexPattern } from "@/constants/matchTypes";
import { formatDate } from "@/lib/format";
import type { AutomationUpdateInput } from "@/types/automation";

export default function AutomationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);

  const { data: automation, isLoading, isError, error, refetch } = useAutomation(id);
  const { data: accounts } = useInstagramAccounts();
  const updateAutomation = useUpdateAutomation(id);
  const remove = useDeleteAutomation();
  // Called unconditionally (Rules of Hooks) — the hook itself no-ops until
  // both an account id and a SPECIFIC_MEDIA instagram_media_id are known.
  const scopedMedia = useMediaByPlatformId(
    automation?.instagram_account_id ?? "",
    automation?.media_scope === "SPECIFIC_MEDIA" ? automation.instagram_media_id : null
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    );
  }

  // 404 (deleted/not owned) gets its own copy per guide §10.2; every other
  // failure (including a mid-session capability 403) goes through the shared
  // QueryErrorState.
  if (isError) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <EmptyState
          icon={FileQuestion}
          title="This automation no longer exists"
          description="It may have been deleted from another session."
          action={<Button variant="outline" render={<Link href="/dashboard/automations" />}>Back to automations</Button>}
        />
      );
    }
    return <QueryErrorState error={error} onRetry={() => refetch()} />;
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
            <Button variant="outline" render={<Link href={`/dashboard/automations/${automation.id}/workflow`} />}>
              <WorkflowIcon className="size-4" />
              {automation.workflow_id ? "Edit workflow" : "Build workflow"}
            </Button>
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
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" />}>
                <Trash2 className="size-4" />
                <span className="sr-only">Delete</span>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this automation?</AlertDialogTitle>
                  <AlertDialogDescription>
                    &ldquo;{automation.keyword}&rdquo; will stop running immediately. This can&apos;t be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={async () => {
                      await remove.mutateAsync(automation.id);
                      router.push("/dashboard/automations");
                    }}
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={automation.enabled ? "active" : "paused"} />
        <Badge variant="outline">{MATCH_TYPE_LABELS[automation.match_type]}</Badge>
        <Badge variant="outline">{automation.media_scope === "SPECIFIC_MEDIA" ? "This post only" : "Every post"}</Badge>
        {automation.workflow_id && <Badge variant="outline">Workflow v{automation.workflow_version}</Badge>}
        {automation.dry_run && <Badge variant="outline">Test mode</Badge>}
      </div>

      <Card>
        <CardContent className="grid grid-cols-3 divide-x divide-border">
          <div className="flex items-center gap-3 pr-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent">
              <Layers className="size-4 text-accent-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Priority</p>
              <p className="font-heading text-xl font-semibold">{automation.priority}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent">
              <Clock className="size-4 text-accent-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Cooldown</p>
              <p className="font-heading text-xl font-semibold">{automation.cooldown_seconds}s</p>
            </div>
          </div>
          <div className="flex items-center gap-3 pl-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent">
              <FlaskConical className="size-4 text-accent-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Max triggers</p>
              <p className="font-heading text-xl font-semibold">{automation.max_triggers_per_user ?? "∞"}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {automation.media_scope === "SPECIFIC_MEDIA" && (
        <Card>
          <CardHeader>
            <CardTitle>Scoped post</CardTitle>
          </CardHeader>
          <CardContent>
            {scopedMedia.isLoading && <Skeleton className="h-16 w-full rounded-lg" />}
            {!scopedMedia.isLoading && scopedMedia.data && (
              <div className="flex items-center gap-3">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {(scopedMedia.data.thumbnail_url || scopedMedia.data.media_url) && (
                    // eslint-disable-next-line @next/next/no-img-element -- remote Meta CDN URL
                    <img
                      src={scopedMedia.data.thumbnail_url ?? scopedMedia.data.media_url ?? undefined}
                      alt={scopedMedia.data.caption ?? "Instagram post"}
                      className="size-full object-cover"
                    />
                  )}
                </div>
                <p className="line-clamp-2 flex-1 text-sm text-muted-foreground">
                  {scopedMedia.data.caption || "No caption"}
                </p>
                {scopedMedia.data.permalink && (
                  <Button variant="ghost" size="icon-sm" render={<a href={scopedMedia.data.permalink} target="_blank" rel="noreferrer" />}>
                    <ExternalLink className="size-4" />
                  </Button>
                )}
              </div>
            )}
            {!scopedMedia.isLoading && !scopedMedia.data && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Images className="size-4 shrink-0" />
                This automation only runs on one specific post — open the{" "}
                <Link
                  href={`/dashboard/instagram-accounts/${automation.instagram_account_id}/media`}
                  className="text-primary hover:underline"
                >
                  Media Library
                </Link>{" "}
                to find it.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Message</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="max-w-sm rounded-2xl rounded-tl-sm bg-muted px-4 py-3 text-sm whitespace-pre-wrap">
            {automation.message_template}
          </div>
          <p className="flex items-center gap-2 truncate border-t border-border pt-3 text-sm text-muted-foreground">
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
  const regexInvalid =
    form.match_type === "REGEX" && !!form.keyword && !isValidRegexPattern(form.keyword);

  async function handleSave() {
    if (regexInvalid) return;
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
              aria-invalid={regexInvalid}
            />
            {regexInvalid && <p className="text-xs text-destructive">That&apos;s not a valid regular expression.</p>}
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
            <div>
              <p className="text-sm font-medium">Test mode</p>
              <p className="text-xs text-muted-foreground">Log matches but never actually send a DM.</p>
            </div>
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
          <Button onClick={handleSave} disabled={isSaving || regexInvalid}>
            {isSaving && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
