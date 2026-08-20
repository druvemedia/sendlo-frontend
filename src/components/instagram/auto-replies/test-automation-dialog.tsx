"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { useTestAutomation } from "@/hooks/automation/useTestAutomation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

interface TestAutomationDialogProps {
  open: boolean;
  onClose: () => void;
  instagramAccountId: string;
  /** The automation being edited — used only to flag when the synthetic comment matched a
   * *different* automation on this account, since the backend tests against all of them, not just
   * this one. */
  automationId?: string;
}

export function TestAutomationDialog({ open, onClose, instagramAccountId, automationId }: TestAutomationDialogProps) {
  const [commentText, setCommentText] = useState("");
  const [commenterUsername, setCommenterUsername] = useState("");
  const test = useTestAutomation();

  useEffect(() => {
    if (!open) {
      setCommentText("");
      setCommenterUsername("");
      test.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    test.mutate({
      instagram_account_id: instagramAccountId,
      comment_text: commentText.trim(),
      commenter_username: commenterUsername.trim() || undefined,
    });
  }

  const error = test.error instanceof ApiError ? test.error : null;
  const result = test.data;
  const matchedOther = result?.matched && automationId && result.automation_id !== automationId;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-[17px] font-semibold tracking-tight">Test with a comment</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Simulates a real comment against your published automations — nothing is actually sent.
                </p>
              </div>
              <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleRun} className="space-y-4">
              {error && <ErrorBanner message={getDisplayMessage(error)} />}
              <FormField label="Comment text" htmlFor="test-comment">
                <Input
                  id="test-comment"
                  placeholder="e.g. giveaway please!"
                  autoFocus
                  disabled={test.isPending}
                  className="h-10 rounded-xl"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
              </FormField>
              <FormField label="Commenter username" htmlFor="test-username" hint="Optional">
                <Input
                  id="test-username"
                  placeholder="jordan.k"
                  disabled={test.isPending}
                  className="h-10 rounded-xl"
                  value={commenterUsername}
                  onChange={(e) => setCommenterUsername(e.target.value)}
                />
              </FormField>
              <Button type="submit" size="sm" className="h-10 w-full rounded-xl" disabled={test.isPending || !commentText.trim()}>
                {test.isPending ? <Loader2 className="size-4 animate-spin" /> : "Run test"}
              </Button>
            </form>

            {result && (
              <div className="mt-5 border-t border-border pt-4">
                {!result.matched ? (
                  <p className="text-[12.5px] text-muted-foreground">
                    {result.note ?? "No automation on this account matched that comment."}
                  </p>
                ) : (
                  <>
                    {matchedOther && (
                      <p className="mb-3 rounded-lg bg-warning/10 p-2.5 text-[11.5px] text-warning">
                        This comment matched a different automation on this account, not the one you&apos;re editing.
                      </p>
                    )}
                    {result.note && <p className="mb-3 text-[11.5px] text-muted-foreground">{result.note}</p>}
                    <div className="space-y-2.5">
                      {result.steps.map((step, i) => (
                        <div key={i} className="rounded-xl border border-border bg-secondary/30 p-3">
                          <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">{step.step_type}</p>
                          {step.rendered_message && <p className="mt-1 text-[12.5px] leading-relaxed">{step.rendered_message}</p>}
                          {step.note && <p className="mt-1 text-[11.5px] text-muted-foreground">{step.note}</p>}
                          {step.timeout_hours != null && (
                            <p className="mt-1 text-[11px] text-muted-foreground">Waits up to {step.timeout_hours}h</p>
                          )}
                          {step.buttons && step.buttons.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {step.buttons.map((b, j) => (
                                <span key={j} className="rounded-md border border-border bg-card px-2 py-0.5 text-[10.5px] font-semibold">
                                  {b.title}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
