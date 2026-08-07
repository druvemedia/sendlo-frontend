"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SubmitState = "idle" | "loading" | "success";

interface SubmitButtonProps {
  state: SubmitState;
  idleLabel: string;
  loadingLabel: string;
  className?: string;
}

/** Idle → spinner+label → checkmark, for the one or two actions per flow that end in a redirect. */
export function SubmitButton({ state, idleLabel, loadingLabel, className }: SubmitButtonProps) {
  return (
    <Button
      type="submit"
      disabled={state !== "idle"}
      className={cn("relative h-12 w-full overflow-hidden rounded-xl text-[15px]", className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        {state === "success" ? (
          <motion.span
            key="success"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 20 }}
            className="flex items-center gap-2"
          >
            <Check className="size-4.5" strokeWidth={2.5} />
          </motion.span>
        ) : state === "loading" ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="flex items-center gap-2"
          >
            <Loader2 className="size-4 animate-spin" />
            {loadingLabel}
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            {idleLabel}
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  );
}
