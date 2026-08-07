"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, LayoutDashboard, Link2, ArrowRight } from "lucide-react";

const STAGES = [
  { icon: Check, text: "Workspace created" },
  { icon: LayoutDashboard, text: "Preparing your dashboard…" },
  { icon: Link2, text: "Connecting your experience…" },
  { icon: ArrowRight, text: "Redirecting…" },
];
const STAGE_MS = 650;

/** A ~2.6s staged transition shown in place of the form once registration actually succeeds. */
export function RegisterSuccessTransition({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (index >= STAGES.length - 1) {
      const t = setTimeout(onDone, STAGE_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setIndex((i) => i + 1), STAGE_MS);
    return () => clearTimeout(t);
  }, [index, onDone]);

  const stage = STAGES[index];
  const Icon = stage.icon;
  const progress = ((index + 1) / STAGES.length) * 100;

  return (
    <div className="flex flex-col items-center gap-6 py-10 text-center">
      <motion.div
        key={index}
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 22 }}
        className="flex size-14 items-center justify-center rounded-full bg-accent text-primary"
      >
        <Icon className="size-6" strokeWidth={2.25} />
      </motion.div>

      <AnimatePresence mode="wait">
        <motion.p
          key={stage.text}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="text-[15px] font-medium"
        >
          {stage.text}
        </motion.p>
      </AnimatePresence>

      <div className="h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-secondary">
        <motion.div
          className="h-full rounded-full bg-primary"
          animate={{ width: `${progress}%` }}
          transition={{ duration: STAGE_MS / 1000, ease: "linear" }}
        />
      </div>
    </div>
  );
}
