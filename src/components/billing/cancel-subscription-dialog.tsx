"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X, Clock, Ban } from "lucide-react";

interface CancelSubscriptionDialogProps {
  open: boolean;
  onClose: () => void;
  /** Formatted for display (e.g. "Mar 5, 2026") — omitted if the status response has no next_billing date. */
  nextBillingLabel?: string;
  onCancelAtPeriodEnd: () => void;
  onCancelImmediately: () => void;
  pending: boolean;
}

export function CancelSubscriptionDialog({
  open,
  onClose,
  nextBillingLabel,
  onCancelAtPeriodEnd,
  onCancelImmediately,
  pending,
}: CancelSubscriptionDialogProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !pending && onClose()}
          />
          <motion.div
            className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-6 shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-[17px] font-semibold tracking-tight">Cancel subscription</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">Choose when your access should end.</p>
              </div>
              <button
                onClick={onClose}
                disabled={pending}
                className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={pending}
                onClick={onCancelAtPeriodEnd}
                className="flex w-full items-start gap-3 rounded-xl border border-border p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/40 disabled:opacity-50"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-accent text-primary">
                  <Clock className="size-4" />
                </span>
                <span>
                  <span className="block text-[13.5px] font-semibold">
                    Cancel at end of billing period
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                    {nextBillingLabel
                      ? `Keep full access until ${nextBillingLabel}. You can undo this anytime before then.`
                      : "Keep full access until your current period ends. You can undo this anytime before then."}
                  </span>
                </span>
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={onCancelImmediately}
                className="flex w-full items-start gap-3 rounded-xl border border-border p-3.5 text-left transition-colors hover:border-destructive/40 hover:bg-destructive/5 disabled:opacity-50"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-destructive/10 text-destructive">
                  <Ban className="size-4" />
                </span>
                <span>
                  <span className="block text-[13.5px] font-semibold text-destructive">Cancel immediately</span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                    Access ends right now instead of at the end of your billing period. This can&apos;t be undone.
                  </span>
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={pending}
              onClick={onClose}
              className="mt-4 w-full rounded-xl border border-border py-2.5 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
            >
              Never mind, keep my subscription
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
