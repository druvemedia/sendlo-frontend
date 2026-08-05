"use client";

import { useState } from "react";
import { Loader2, MessageSquareText, MousePointerClick, Send, Timer } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { useTestAutomation } from "@/hooks/automation/useTestAutomation";
import type { StepType } from "@/types/workflow";

const STEP_ICON: Record<StepType, typeof Send> = {
  SEND_DM: Send,
  PUBLIC_REPLY: MessageSquareText,
  HIDE_COMMENT: MousePointerClick,
  WAIT_FOR_MESSAGE: Timer,
};

// POST /automation/test — a dry-run simulation only. No cooldown/trigger
// writes, no real Meta call, nothing sent — the only way to preview a
// workflow before it goes live (docs/WORKFLOW_ENGINE_INTEGRATION.md §7).
export function TestAutomationDialog({
  open,
  onOpenChange,
  instagramAccountId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instagramAccountId: string;
}) {
  const [commentText, setCommentText] = useState("");
  const [username, setUsername] = useState("");
  const test = useTestAutomation();

  function handleRun() {
    if (!commentText.trim()) return;
    test.mutate({
      instagram_account_id: instagramAccountId,
      comment_text: commentText,
      commenter_username: username || undefined,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Test this automation</DialogTitle>
          <DialogDescription>
            Simulates a comment against your real automations — nothing is sent, no cooldowns are used.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="test-comment">Sample comment</Label>
            <Input
              id="test-comment"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="e.g. link please!"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="test-username">Commenter username (optional)</Label>
            <Input
              id="test-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="jane_doe"
            />
          </div>

          {test.data && (
            <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
              {!test.data.matched ? (
                <p className="text-sm text-muted-foreground">No automation would match this comment.</p>
              ) : (
                <>
                  <p className="text-sm font-medium">
                    Matched{test.data.workflow_id ? ` — workflow v${test.data.workflow_version}` : " — legacy single message"}
                  </p>
                  {test.data.note && <p className="text-xs text-muted-foreground">{test.data.note}</p>}
                  <div className="flex flex-col gap-2">
                    {test.data.steps.map((s, i) => {
                      const Icon = STEP_ICON[s.step_type];
                      return (
                        <div key={i} className="flex gap-2 rounded-md bg-muted/50 p-2.5">
                          <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                          <div className="flex flex-col gap-1 text-sm">
                            {s.rendered_message && <p>{s.rendered_message}</p>}
                            {s.buttons && s.buttons.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {s.buttons.map((b, bi) => (
                                  <Badge key={bi} variant="outline">{b.title}</Badge>
                                ))}
                              </div>
                            )}
                            {s.note && <p className="text-xs text-muted-foreground">{s.note}</p>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button onClick={handleRun} disabled={!commentText.trim() || test.isPending}>
            {test.isPending && <Loader2 className="size-4 animate-spin" />}
            Run test
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
