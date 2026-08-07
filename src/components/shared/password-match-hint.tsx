"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Check } from "lucide-react";

export function PasswordMatchHint({ password, confirm }: { password: string; confirm: string }) {
  const matches = confirm.length > 0 && confirm === password;

  return (
    <AnimatePresence>
      {matches && (
        <motion.p
          initial={{ opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="flex items-center gap-1.5 text-xs font-medium text-success"
        >
          <Check className="size-3.5" />
          Passwords match
        </motion.p>
      )}
    </AnimatePresence>
  );
}
